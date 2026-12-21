# Security Specification — Radena Retail Pro (Firestore)

## 1. Data Invariants
1. **Default Deny:** Seluruh path di luar daftar koleksi eksplisit wajib ditolak (`allow read, write: if false`).
2. **Verified Identity:** Semua operasi tulis wajib memiliki `request.auth != null && request.auth.token.email_verified == true`.
3. **No Self-Assigned Admin:** Pengguna baru yang membuat dokumen `/users/{uid}` hanya boleh mengisi `role: 'kasir'` dan `active: true`, kecuali email terverifikasi milik admin utama (`radena.digital@gmail.com`).
4. **PII Isolation:** Dokumen `/users/{userId}` berisi `email` sehingga `get` hanya diizinkan untuk pemilik (`isOwner(userId)`) atau `isAdmin()`, dan `list` hanya untuk `isAdmin()`.
5. **Active Staff Gate:** Seluruh akses data toko (`/stores/{storeId}` dan subkoleksinya) mewajibkan `isActiveStaff()` (dokumen `/users/{uid}` ada dengan `active == true`, atau email terverifikasi `radena.digital@gmail.com`).
6. **Parent Integrity (Master Gate):** Pembuatan/pembaruan produk, transaksi, dan mutasi stok di bawah `/stores/{storeId}` wajib memastikan dokumen induk `/stores/{storeId}` ada (`existsAfter`).
7. **Terminal State Lock:** Transaksi dengan `status == 'voided'` tidak boleh diubah lagi oleh siapa pun (termasuk admin). Pembatalan hanya sah dari `completed -> voided` oleh admin.
8. **Immutable Audit Trail:** Dokumen `stockMovements` tidak dapat di-`update` atau di-`delete`. Kasir hanya dapat membuat mutasi bertipe `'sale'`, sedangkan `'refund'`, `'restock'`, `'adjustment'`, `'initial'` hanya oleh admin.
9. **Scoped List Queries:** Kasir hanya dapat melakukan `list` transaksi dengan `resource.data.cashierId == request.auth.uid` dan `stockMovements` dengan `resource.data.actorId == request.auth.uid`. Admin dapat melihat semua.
10. **Strict Timestamps & Schema:** Setiap field `createdAt`, `updatedAt`, dan `voidedAt` wajib sama dengan `request.time`. Setiap dokumen wajib melewati helper `isValid[Entity]()` dengan `hasAll`, `hasOnly`, batas `.size()`, dan pengecekan tipe data.

## 2. The "Dirty Dozen" Malicious Payloads (Must Return PERMISSION_DENIED)

1. **Self-Assigned Admin on Signup (`/users/attacker`)**
   ```json
   { "email": "attacker@gmail.com", "displayName": "Hacker", "photoURL": "", "role": "admin", "active": true, "createdAt": "<request.time>", "updatedAt": "<request.time>" }
   ```
2. **Email Spoofing (Unverified Admin Email)**
   - Auth token: `{ email: "radena.digital@gmail.com", email_verified: false }` trying to read `/users/other` or write `/stores/main`.
3. **PII Read Leak (`GET /users/victimUid` by another kasir)**
   - Authenticated kasir attempts to read another user's profile containing email.
4. **Shadow Field Injection on Product Create (`/stores/main/products/prod_1`)**
   ```json
   { "sku": "SKU-1", "name": "Test", "category": "Umum", "unit": "pcs", "costPrice": 1000, "price": 2000, "stock": 10, "minStock": 2, "createdBy": "<uid>", "createdAt": "<request.time>", "updatedAt": "<request.time>", "isFeaturedHack": true }
   ```
5. **Poisoned Oversized Document ID (`/stores/main/products/<150-char-invalid-id!>`)**
   - Valid body, invalid path ID containing spaces/symbols or length > 128.
6. **Kasir Raises Product Stock / Changes Price (`UPDATE /stores/main/products/prod_1`)**
   ```json
   { "stock": 9999, "price": 1, "updatedAt": "<request.time>" }
   ```
7. **Transaction Identity Spoofing (`CREATE /stores/main/transactions/tx_1`)**
   - Kasir sets `cashierId: "other_user_uid"` instead of `request.auth.uid`.
8. **Transaction Underpayment (`CREATE /stores/main/transactions/tx_2`)**
   - Kasir submits `total: 50000`, `amountPaid: 10000`, `status: "completed"`.
9. **Transaction Voided State Mutation (`UPDATE /stores/main/transactions/tx_voided`)**
   - Even admin tries to revert `status: "voided"` back to `"completed"` or edit `total`.
10. **Unscoped Kasir List Query (`LIST /stores/main/transactions` without `where('cashierId', '==', uid)`)**
    - Kasir tries to scrape all transactions across cashiers.
11. **Fake Client Timestamp (`CREATE /stores/main/products/prod_2`)**
    - Admin sends `createdAt: "2020-01-01T00:00:00Z"` instead of `serverTimestamp()`.
12. **Mutate / Delete Audit Log (`UPDATE` or `DELETE /stores/main/stockMovements/mov_1`)**
    - Admin or kasir attempts to alter or delete a stock movement audit entry.
