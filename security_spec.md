# SmartScan Firestore Security Specification

## 1. Data Invariants
1. **Identity & Tiered Verification**: Anonymous or signed-in users (`request.auth != null`) may manage their own profile, friend links, shared documents, and feedback. Cloud document backups (`/users/{userId}/documents/**`) strictly require `request.auth.token.email_verified == true`, and admin actions require `request.auth.token.email_verified == true` matching the bootstrapped admin account or `/admins/{uid}`.
2. **PII Isolation**: `/users/{userId}` is strictly owner-only (`request.auth.uid == userId`, `allow list: if false`). `/profileCodes/{code}` contains NO `email` or PII fields (`allow list: if false`, exact-code `get` only).
3. **1-to-1 Code Binding & Integrity**: `/users/{userId}` and `/profileCodes/{code}` are atomically linked on creation (`getAfter` mutually pins `ownerUid == userId` and `friendCode == code`). Codes must match `^SS-[A-Z0-9]{4}-[A-Z0-9]{4}$`.
4. **Friend Referential Integrity**: A user can only add `/users/{userId}/friends/{friendUid}` if `users/{userId}` exists, `userId == request.auth.uid`, `friendUid != request.auth.uid`, and `/profileCodes/{friendCode}` exists with `ownerUid == friendUid`.
5. **Document Sharing Gate**: Creating `/sharedDocuments/{shareId}` requires `senderUid == request.auth.uid`, `recipientUid != request.auth.uid`, `status == 'sent'`, `request.time` timestamps, sender's own `friendCode == senderCode`, and an active friend record with `friendCode == recipientCode`.
6. **Master Gate & Raster Image Guard on Pages**: Both `/users/{userId}/documents/{docId}/pages/{pageId}` and `/sharedDocuments/{shareId}/pages/{pageId}` validate parent existence/ownership (`get`/`exists`/`existsAfter`/`getAfter`), `pageIndex < parent.pageCount`, and strictly require raster base64 data URIs (`data:image/jpeg`, `jpg`, `png`, `webp`).
7. **Terminal State Locking**: `/sharedDocuments/{shareId}` transitions only once from `'sent'` to `'received'` by `recipientUid` (`affectedKeys().hasOnly(['status', 'updatedAt'])`). Feedback updates are admin-only (`status: 'reviewed'`, immutable author/message fields).
8. **Query Enforcement & Deletion**: Every `allow list` rule evaluates `resource.data` directly against `request.auth.uid` (or `isAdmin()`), and owners can delete all of their own documents, pages, friends, shares, profile code, and feedback records for Play Store account deletion compliance.

## 2. Adversarial Verification Cases (Expected: PERMISSION_DENIED)
1. **Spoofed User Profile UID**: Creating `/users/victimUid` as `attackerUid` with `uid: "victimUid"`.
2. **Shadow Field Injection on Profile**: Creating `/users/attackerUid` with an extra ghost field `{ ..., isAdmin: true }`.
3. **Unverified Email Cloud Backup**: Writing to `/users/{uid}/documents/{docId}` with `email_verified == false`.
4. **Cross-User PII Read**: `attackerUid` calling `get(/users/victimUid)`.
5. **Hijacking Someone Else's Profile Code**: Updating `/profileCodes/SS-1234-ABCD` (owned by `victimUid`) as `attackerUid`.
6. **Code Path Mismatch**: Creating `/profileCodes/SS-1111-2222` with body `code: "SS-9999-8888"`.
7. **Orphan Friend Injection**: Adding `/users/attackerUid/friends/fakeUid` where `/profileCodes/{friendCode}` does not exist.
8. **Self-Friend / Spoofed Friend**: Adding `/users/attackerUid/friends/attackerUid` or mismatched `ownerUid != request.auth.uid`.
9. **Unsolicited Document Spam**: Creating `/sharedDocuments/share1` targeting `victimUid` without `victimUid` existing in `users/attackerUid/friends`.
10. **Forged Timestamp / Terminal Status Skip**: Creating `/sharedDocuments/share1` with `status: "received"` or a backdated `createdAt`.
11. **Oversized Page Poisoning**: Creating `/sharedDocuments/share1/pages/p0` with `imageData` > 900,000 chars or `shareId` mismatch.
12. **Blanket List Scraping**: Listing `/sharedDocuments` without `senderUid`/`recipientUid` filter, or listing `/profileCodes` or `/users`.
13. **Cross-User Cloud Backup Access**: Reading, writing, or listing `/users/victimUid/documents` as `attackerUid`.
14. **Orphan Cloud Page**: Creating `/users/{uid}/documents/missingDoc/pages/p0` without parent document.
15. **Locked Vault Cloud Exclusion**: Pushing folder `'Kilitli'` to `/users/{uid}/documents`.
16. **Friend Code Binding Hijack**: Creating `/users/attacker` pointing to an existing victim's `friendCode`.
17. **SVG/XSS ImageData Injection**: Writing `data:image/svg+xml;base64,...` or remote URL into `imageData`.
18. **Spoofed SenderCode on Share**: Creating `/sharedDocuments` with `senderCode` not matching `users/{uid}.friendCode`.
