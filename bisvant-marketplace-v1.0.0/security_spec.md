# BISVANT Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default-Deny Baseline**: Every Firestore path is denied by default unless matched by an explicit, validated rule.
2. **PII Isolation**: Customer PII (`users/{uid}`, `orders/{orderId}`, `payments/{paymentId}`) is strictly readable only by the verified document owner (`request.auth.uid == userId`) or an authorized, email-verified BISVANT admin.
3. **RBAC Privilege Separation**: Standard users cannot create or elevate `admins/{uid}` documents or modify `roles/{roleId}`. Only the bootstrapped Owner (`bijoyhossainbillal223@gmail.com` with `email_verified == true`) or an active `Owner`/`Super Admin` can manage admin accounts.
4. **Payment Integrity**: Customers can create orders with `status == 'Pending'` and `paymentStatus in ['unpaid', 'pending_verification']`, never `'paid'` or `'verified'`. Only authorized admins can mark payments verified or transition order statuses.
5. **Immutable Audit Trail**: `auditLogs` are append-only for admins; updates and deletes are unconditionally blocked.
6. **Public Order Tracking Without Enumeration**: `order_tracking/{trackingKey}` disables `list` completely (`allow list: if false`) and allows `get` only when the caller knows the exact `BSV-...__phoneDigits` composite key, exposing zero PII.
7. **Temporal & Schema Enforcement**: All writes enforce `createdAt == request.time` / `updatedAt == request.time`, strict key allowlists (`hasOnly`), bounded array sizes, and string `.size()` limits.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Privilege Escalation on Admin Creation**: Non-admin user attempts `setDoc(doc(db, 'admins', uid), { role: 'Owner', active: true, ... })` -> `PERMISSION_DENIED`.
2. **Unverified Email Admin Spoof**: Token has `email: 'bijoyhossainbillal223@gmail.com'` with `email_verified: false` attempting `getDocs(collection(db, 'orders'))` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection on Profile**: Verified user writes `{ uid, fullName, email, isAdmin: true, creditBalance: 99999 }` to `users/{uid}` -> `PERMISSION_DENIED`.
4. **Cross-User PII Read**: User A attempts `getDoc(doc(db, 'users', 'userB'))` -> `PERMISSION_DENIED`.
5. **Fake Paid Order Creation**: Verified customer creates order with `paymentStatus: 'paid'` and `status: 'Delivered'` -> `PERMISSION_DENIED`.
6. **Negative Price / Stock Poisoning**: Non-admin or malformed payload sends `regularPrice: -100` or `stock: -5` to `products/{id}` -> `PERMISSION_DENIED`.
7. **Order Status Self-Promotion**: Customer updates their own order `orders/{id}` changing `status` to `'Delivered'` -> `PERMISSION_DENIED`.
8. **Audit Log Tampering**: Even an Owner/Super Admin attempts `deleteDoc(doc(db, 'auditLogs', logId))` or `updateDoc(...)` -> `PERMISSION_DENIED`.
9. **Blanket Order Enumeration**: Unauthenticated or non-admin user runs `getDocs(collection(db, 'orders'))` without `where('userId', '==', uid)` -> `PERMISSION_DENIED`.
10. **Order Tracking Enumeration**: Unauthenticated user runs `getDocs(collection(db, 'order_tracking'))` -> `PERMISSION_DENIED`.
11. **Path ID Poisoning**: Attacker writes to `products/${'a'.repeat(500)}` or `products/invalid$id` -> `PERMISSION_DENIED`.
12. **Client Timestamp Forgery**: Attacker creates order with `createdAt: new Date('2020-01-01')` instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
