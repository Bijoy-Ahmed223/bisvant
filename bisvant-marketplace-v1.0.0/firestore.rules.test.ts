/**
 * BISVANT Firestore Security Rules Verification Spec (Phase 0 TDD)
 * Run against Firebase Emulator Suite (@firebase/rules-unit-testing) when testing locally.
 */
export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Non-admin self-promotion in admins collection', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified email admin spoof', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Shadow field injection (isAdmin/creditBalance) on user profile', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Cross-user PII read on users/{otherUid}', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Customer creating pre-paid or Delivered order', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Negative price or stock poisoning on products', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Customer self-promoting order status to Delivered', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Audit log deletion or mutation attempt', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Blanket unauthenticated list on orders', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Enumeration list query on order_tracking', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Path ID poisoning (>128 chars or invalid chars)', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Client-forged createdAt timestamp instead of serverTimestamp', expected: 'PERMISSION_DENIED' },
] as const;
