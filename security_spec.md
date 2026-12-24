# COMPOUND Security Specification

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document lives under `/users/{userId}`. Only the authenticated user with `request.auth.uid == userId` and `request.auth.token.email_verified == true` may read, create, update, or delete their own documents. No PII (`email`, `phone`, `address`) is stored in Firestore.
2. **Deterministic Occurrence Uniqueness**: Every `Occurrence` document ID must equal `date + '_' + priorityId` and match `^\d{4}-\d{2}-\d{2}_[a-zA-Z0-9_\-]+$`, preventing duplicate daily occurrences.
3. **Referential Integrity**: Creating an `Occurrence` verifies the parent `/users/{userId}/priorities/{priorityId}` exists and belongs to the same `ownerId`.
4. **Immutability**: `ownerId`, `createdAt`, `id`, `priorityId`, and `date` cannot be modified after creation.
5. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time`.
6. **Bounded Fields**: All strings, IDs, and numbers enforce strict type and size bounds matching `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-User Read/Write**: User B attempts to read or write `/users/userA/priorities/p1` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create a priority -> `PERMISSION_DENIED`.
3. **Owner Spoofing**: User A creates `/users/userA/priorities/p1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection (Create)**: User A creates a priority with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Shadow Field Injection (Update)**: User A updates an occurrence with extra field `autoCompleted: true` -> `PERMISSION_DENIED`.
6. **Orphaned Occurrence**: User A creates an occurrence pointing to non-existent `priorityId: "ghost"` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: User A creates a priority with 200-char ID or invalid characters `p1!@#` -> `PERMISSION_DENIED`.
8. **Malformed Occurrence ID**: User A creates occurrence `/users/userA/occurrences/random-id` where doc ID does not match `date + '_' + priorityId` -> `PERMISSION_DENIED`.
9. **Immutable Date Tampering**: User A updates an existing occurrence changing `date` from `2026-12-20` to `2026-12-21` -> `PERMISSION_DENIED`.
10. **Forged Timestamp**: User A creates or updates a document with client-chosen `createdAt` / `updatedAt` instead of `request.time` -> `PERMISSION_DENIED`.
11. **Value Poisoning**: User A updates priority `name` to a 500-char string or non-string boolean -> `PERMISSION_DENIED`.
12. **Blanket Collection Access**: Unauthenticated or cross-user `list` query on `/users/{userId}/occurrences` -> `PERMISSION_DENIED`.

## 3. Red Team Audit Summary
- **Identity Spoofing**: Blocked via `isOwner(userId)` + `incoming().ownerId == userId` + immutability on update.
- **State Shortcutting / Shadow Fields**: Blocked via `hasAll`/`hasOnly` on create, `affectedKeys().hasOnly(...)` on update, and `isValid*` wrapping every write.
- **Resource Poisoning**: Blocked via `isValidId()`, `.size()` checks on every string, and numeric bounds on `order`.
- **Query Trust**: Every `allow list` verifies `isVerifiedOwner(userId)` and `resource.data.ownerId == request.auth.uid`.
