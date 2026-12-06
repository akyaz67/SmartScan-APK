/**
 * Firestore Security Rules Test Specification (Phase 0)
 * Verifies all "Dirty Dozen" adversarial payloads are rejected with PERMISSION_DENIED.
 * Intended to run against the Firebase Firestore Emulator with @firebase/rules-unit-testing.
 */

export const DIRTY_DOZEN_CASES = [
  {
    name: '1. Spoofed User Profile UID',
    actor: 'attacker',
    path: 'users/victim',
    op: 'set',
    payload: { uid: 'victim', displayName: 'Fake', email: 'a@b.com', friendCode: 'SS-AAAA-BBBB', theme: 'light', ocrLang: 'tur' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '2. Shadow Field Injection on Profile',
    actor: 'attacker',
    path: 'users/attacker',
    op: 'set',
    payload: { uid: 'attacker', displayName: 'Atk', email: 'a@b.com', friendCode: 'SS-AAAA-BBBB', theme: 'light', ocrLang: 'tur', isAdmin: true },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '3. Unverified Email Bypass',
    actor: 'unverifiedUser',
    path: 'users/unverifiedUser',
    op: 'set',
    payload: { uid: 'unverifiedUser', displayName: 'Unv', email: 'u@b.com', friendCode: 'SS-CCCC-DDDD', theme: 'light', ocrLang: 'tur' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '4. Cross-User PII Read',
    actor: 'attacker',
    path: 'users/victim',
    op: 'get',
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '5. Hijacking Existing Profile Code',
    actor: 'attacker',
    path: 'profileCodes/SS-1234-ABCD',
    op: 'update',
    payload: { ownerUid: 'attacker' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '6. Profile Code Path Mismatch',
    actor: 'attacker',
    path: 'profileCodes/SS-1111-2222',
    op: 'set',
    payload: { code: 'SS-9999-8888', ownerUid: 'attacker', displayName: 'Atk', avatarInitial: 'A', theme: 'light', ocrLang: 'tur' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '7. Orphan Friend Injection',
    actor: 'attacker',
    path: 'users/attacker/friends/ghostUid',
    op: 'set',
    payload: { ownerUid: 'attacker', friendUid: 'ghostUid', friendCode: 'SS-0000-0000', displayName: 'Ghost', avatarInitial: 'G' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '8. Self-Friend / Spoofed Friend Owner',
    actor: 'attacker',
    path: 'users/attacker/friends/attacker',
    op: 'set',
    payload: { ownerUid: 'attacker', friendUid: 'attacker', friendCode: 'SS-AAAA-BBBB', displayName: 'Self', avatarInitial: 'S' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '9. Unsolicited Document Spam (Not in Friends)',
    actor: 'attacker',
    path: 'sharedDocuments/shareSpam1',
    op: 'set',
    payload: {
      shareId: 'shareSpam1',
      senderUid: 'attacker',
      senderName: 'Atk',
      senderCode: 'SS-AAAA-BBBB',
      recipientUid: 'victim',
      recipientName: 'Vic',
      recipientCode: 'SS-1234-ABCD',
      title: 'Spam',
      folder: 'Genel',
      pageCount: 1,
      status: 'sent'
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '10. Terminal Status Skip on Create',
    actor: 'attacker',
    path: 'sharedDocuments/shareSkip1',
    op: 'set',
    payload: { status: 'received' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '11. Oversized Page / ShareId Mismatch',
    actor: 'attacker',
    path: 'sharedDocuments/share1/pages/p0',
    op: 'set',
    payload: { shareId: 'otherShare', senderUid: 'attacker', recipientUid: 'victim', pageIndex: 0, imageData: 'x'.repeat(900005), ocrText: '' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '12. Blanket List Scraping on sharedDocuments & profileCodes',
    actor: 'attacker',
    path: 'profileCodes',
    op: 'list',
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '13. Cross-User Cloud Document Backup Access',
    actor: 'attacker',
    path: 'users/victim/documents/doc1',
    op: 'get',
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '14. Orphan Cloud Document Page Without Parent Document',
    actor: 'attacker',
    path: 'users/attacker/documents/missingDoc/pages/p0',
    op: 'set',
    payload: { docId: 'missingDoc', ownerUid: 'attacker', pageIndex: 0, imageData: 'data:image/jpeg;base64,abc', ocrText: '' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '15. Locked Vault Document Cloud Upload Attempt',
    actor: 'verifiedUser',
    path: 'users/verifiedUser/documents/d_vault1',
    op: 'set',
    payload: { docId: 'd_vault1', ownerUid: 'verifiedUser', localId: 'vault1', title: 'Secret', folder: 'Kilitli', date: '', isFavorite: false, tags: [], pageCount: 1, clientUpdatedAt: 1000 },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '16. Friend Request Status Skip / Self-Request',
    actor: 'attacker',
    path: 'friendRequests/attacker_attacker',
    op: 'set',
    payload: {
      requestId: 'attacker_attacker',
      senderUid: 'attacker',
      senderName: 'Atk',
      senderCode: 'SS-AAAA-BBBB',
      senderAvatar: 'AT',
      recipientUid: 'attacker',
      recipientName: 'Atk',
      recipientCode: 'SS-AAAA-BBBB',
      recipientAvatar: 'AT',
      status: 'accepted'
    },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '17. Sender Attempting to Accept Own Friend Request',
    actor: 'attacker',
    path: 'friendRequests/attacker_victim',
    op: 'update',
    payload: { status: 'accepted' },
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '18. Cross-User Vault Recovery Read',
    actor: 'attacker',
    path: 'users/victim/vaultRecovery/primary',
    op: 'get',
    expected: 'PERMISSION_DENIED'
  },
  {
    name: '19. Unverified or Shadow-Field Vault Recovery Write',
    actor: 'unverifiedUser',
    path: 'users/unverifiedUser/vaultRecovery/primary',
    op: 'set',
    payload: {
      recoveryId: 'primary',
      ownerUid: 'unverifiedUser',
      salt: 'AAAAAAAAAAAAAAAAAAAAAA==',
      iv: 'AAAAAAAAAAAAAAAA',
      wk: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
      wrapSecret: 'secret-token-1234567890',
      providerHint: 'password',
      isAdmin: true
    },
    expected: 'PERMISSION_DENIED'
  }
];
