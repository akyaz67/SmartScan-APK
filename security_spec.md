# SmartScan Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Identity & Verification**: Only authenticated users with `request.auth.token.email_verified == true` may read or write any application data.
2. **PII Isolation**: `users/{userId}` contains `email` and is strictly owner-only (`request.auth.uid == userId`). `profileCodes/{code}` contains NO `email` or PII fields.
3. **Code Integrity**: A `profileCodes/{code}` document can only be created or updated by its `ownerUid == request.auth.uid`, and `code` must strictly match `^SS-[A-Z0-9]{4}-[A-Z0-9]{4}$` and equal the document ID.
4. **Friend Referential Integrity**: A user can only add a `users/{userId}/friends/{friendUid}` record if `userId == request.auth.uid`, `friendUid != request.auth.uid`, and `profileCodes/{friendCode}` exists with `ownerUid == friendUid`.
5. **Document Sharing Gate**: A user can only create `sharedDocuments/{shareId}` if `senderUid == request.auth.uid`, `recipientUid != request.auth.uid`, `status == 'sent'`, `createdAt == request.time`, `updatedAt == request.time`, and `users/{senderUid}/friends/{recipientUid}` exists.
6. **Master Gate on Pages**: Every `sharedDocuments/{shareId}/pages/{pageId}` write checks the parent `sharedDocuments/{shareId}` document via `get()` / `exists()` (or `getAfter()` for atomic batch creation) so `senderUid` and `recipientUid` match the parent envelope and cannot be forged.
7. **Terminal State Locking**: A `sharedDocuments/{shareId}` record starts with `status == 'sent'`. Only the `recipientUid` may transition `status` from `'sent'` to `'received'` (with `affectedKeys().hasOnly(['status', 'updatedAt'])`). Once `'received'`, no further status updates are allowed.
8. **Query Enforcement**: Every `allow list` rule evaluates `resource.data` directly against `request.auth.uid` without `get()` lookups.
9. **Friend Request State & Participant Integrity**: A `friendRequests/{requestId}` document may only be created with `senderUid == request.auth.uid`, `recipientUid != request.auth.uid`, `status == 'pending'`, valid `profileCodes` matching both UIDs, and `request.time` timestamps. Only `recipientUid` can transition `status` from `'pending'` to `'accepted'` or `'declined'` (terminal state lock).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Spoofed User Profile UID**: Creating `/users/victimUid` as `attackerUid` with `uid: "victimUid"`.
2. **Shadow Field Injection on Profile**: Creating `/users/attackerUid` with an extra ghost field `{ ..., isAdmin: true }`.
3. **Unverified Email Bypass**: Attempting any write when `request.auth.token.email_verified == false`.
4. **Cross-User PII Read**: `attackerUid` calling `get(/users/victimUid)` to steal `email`.
5. **Hijacking Someone Else's Profile Code**: Updating `/profileCodes/SS-1234-ABCD` (owned by `victimUid`) as `attackerUid` to overwrite `ownerUid`.
6. **Code Path Mismatch**: Creating `/profileCodes/SS-1111-2222` with body `code: "SS-9999-8888"`.
7. **Orphan Friend Injection**: Adding `/users/attackerUid/friends/fakeUid` where `/profileCodes/{friendCode}` does not exist.
8. **Self-Friend / Spoofed Friend**: Adding `/users/attackerUid/friends/attackerUid` or mismatched `ownerUid != request.auth.uid`.
9. **Unsolicited Document Spam**: Creating `/sharedDocuments/share1` targeting `victimUid` without `victimUid` existing in `users/attackerUid/friends`.
10. **Forged Timestamp / Terminal Status Skip**: Creating `/sharedDocuments/share1` with `status: "received"` or a backdated `createdAt`.
11. **Oversized Page Poisoning**: Creating `/sharedDocuments/share1/pages/p0` with `imageData` larger than 900,000 characters or `shareId` mismatching parent.
12. **Blanket List Scraping**: Listing `/sharedDocuments` without a filter constraining `senderUid == request.auth.uid` or `recipientUid == request.auth.uid`, or listing `/profileCodes` altogether.
13. **Cross-User Cloud Backup Access**: Reading, writing, or listing `/users/victimUid/documents` as `attackerUid`, or creating a backup page without a matching parent `/users/{userId}/documents/{docId}`.
14. **Locked Vault Cloud Exclusion & Verified Email Backup**: Documents in the `Kilitli` folder must remain strictly local (rejected by rules if pushed to `/users/{userId}/documents`), and cloud document backup requires `request.auth.token.email_verified == true`.
15. **Self/Spoofed Friend Request & Status Hijack**: Creating `/friendRequests/req1` targeting oneself, spoofing `senderUid != request.auth.uid`, creating with `status: 'accepted'`, or updating `status` from `'declined'` back to `'accepted'` as sender.
