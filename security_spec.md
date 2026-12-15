# Security Specification — ToonCraft Studio Monetization & Developer Admin

## 1. Data Invariants
1. **Owner-Only Admin Access**: Only the verified owner email (`thakursunita98133@gmail.com`) or an explicit `/admins/{uid}` record can read all users, list all payment orders, approve/reject orders, edit subscription plans, or modify payout settings (`/config/monetization`).
2. **Self-Upgrade Prevention**: A standard user can create their `/users/{uid}` document ONLY with `planId: "free"`, `freeExportsUsed: 0`, `paidExportsRemaining: 0`, `totalExports: 0`, and `subscriptionExpiresAt: 0`. On updates, a standard user may ONLY increment `freeExportsUsed` by `+1` or decrement positive `paidExportsRemaining` by `-1` (plus `totalExports + 1`) or update `displayName`. They can NEVER change `planId`, `subscriptionExpiresAt`, or increase credits.
3. **Order Integrity**: A user can create a `/paymentOrders/{orderId}` ONLY for their own `uid`, ONLY if their `/users/{uid}` document exists, and ONLY with `status: "pending"` and `adminNote: ""`. Only an admin can update `status` to `"approved"` or `"rejected"`.
4. **PII Isolation**: User emails in `/users/{userId}` and `/paymentOrders/{orderId}` can ONLY be read by the owning user or an admin. List queries on `/paymentOrders` are enforced rule-side (`resource.data.uid == request.auth.uid || isAdmin()`).
5. **Temporal Integrity**: All `createdAt` and `updatedAt` fields must equal `request.time`; `createdAt` and `uid` are immutable after creation.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Assigned Paid Plan on Signup**: User creates `/users/u1` with `planId: "plan_849"` and `paidExportsRemaining: -1` -> MUST be `PERMISSION_DENIED`.
2. **Credit Inflation Update**: User updates `/users/u1` setting `paidExportsRemaining: 999` -> MUST be `PERMISSION_DENIED`.
3. **Free Quota Reset Attack**: User updates `/users/u1` decrementing `freeExportsUsed` from `3` to `0` -> MUST be `PERMISSION_DENIED`.
4. **Shadow Field Injection**: User creates `/users/u1` with extra ghost field `isAdmin: true` -> MUST be `PERMISSION_DENIED`.
5. **Cross-User PII Read**: Authenticated user `u2` calls `get` on `/users/u1` -> MUST be `PERMISSION_DENIED`.
6. **Unauthorized Admin List Scrape**: Authenticated user `u2` calls `list` on `/users` or `/paymentOrders` without matching `uid` -> MUST be `PERMISSION_DENIED`.
7. **Self-Approved Payment Order on Create**: User creates `/paymentOrders/ord1` with `status: "approved"` -> MUST be `PERMISSION_DENIED`.
8. **User Order Tampering**: User updates their own `/paymentOrders/ord1` to `status: "approved"` -> MUST be `PERMISSION_DENIED`.
9. **Spoofed Payment Order UID**: User `u2` creates `/paymentOrders/ord2` with `uid: "u1"` -> MUST be `PERMISSION_DENIED`.
10. **Unverified Admin Email Spoof**: Request with `email: "thakursunita98133@gmail.com"` and `email_verified: false` tries to write `/config/monetization` -> MUST be `PERMISSION_DENIED`.
11. **Merchant UPI Hijack**: Standard user attempts to update `/config/monetization` with attacker `upiId` -> MUST be `PERMISSION_DENIED`.
12. **ID Poisoning & Payload Bloat**: User attempts to create `/paymentOrders/<200-char-invalid-id>` or `utrReference` with 5000 chars -> MUST be `PERMISSION_DENIED`.
