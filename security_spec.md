# FocusX Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership & PII Isolation**: `/users/{userId}` contains private PII (`email`). Only the verified authenticated owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) may `get`, `create`, `update`, or `delete` their own document. Listing `/users` is unconditionally denied (`allow list: if false`).
2. **Master Gate Relational Sync**: Every subcollection document under `/users/{userId}/tasks/{taskId}` and `/users/{userId}/focusLogs/{logId}` requires the parent `/users/{userId}` document to exist (`exists(/databases/$(database)/documents/users/$(userId))`).
3. **Immutable Ownership & Timestamps**: `uid` / `ownerId` and `createdAt` can never be changed after creation, and `createdAt` / `updatedAt` must strictly equal `request.time`.
4. **Strict Field Allowlists & Bounds**: Every create validates exact required and allowed keys (`hasAll` + `hasOnly`), every string enforces `.size()` limits, every numeric field enforces min/max bounds, and every document ID enforces `isValidId()` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
5. **Action-Based Updates**: Updates to `/users/{userId}` and `/users/{userId}/tasks/{taskId}` are partitioned into explicit named actions guarded by `affectedKeys().hasOnly(...)` and wrapped by `isValidUserProfile(incoming())` / `isValidTask(incoming())`.
6. **Immutable Focus Logs**: Completed `/users/{userId}/focusLogs/{logId}` entries cannot be updated (`allow update: if false`).

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Cross-User PII Read**: Authenticated user `bob` attempts `get(/users/alice)`.
2. **User Collection Scraping**: Authenticated user `alice` attempts `list(/users)`.
3. **Unverified Email Write**: Authenticated user `alice` with `email_verified: false` attempts `create(/users/alice)`.
4. **Shadow/Ghost Field Injection (Profile)**: `alice` creates `/users/alice` with extra field `role: "admin"` or `isAdmin: true`.
5. **Identity Spoofing on Profile Create**: `alice` creates `/users/alice` with `uid: "bob"`.
6. **Client Timestamp Forgery**: `alice` creates `/users/alice` with client-forged `createdAt` not equal to `request.time`.
7. **Orphaned Task Write**: `alice` creates `/users/alice/tasks/t1` when `/users/alice` does not exist.
8. **ID Poisoning Attack**: `alice` creates `/users/alice/tasks/bad..id$with/spaces` or a 200-char task ID.
9. **Value Poisoning on Update**: `alice` updates `/users/alice/tasks/t1` setting `status: "invalid-state"` or a 500-char `title`.
10. **Immutable Field Mutation**: `alice` updates `/users/alice/tasks/t1` attempting to alter `ownerId` or `createdAt`.
11. **Focus Log Tampering**: `alice` attempts `update(/users/alice/focusLogs/f1)` to inflate `durationMinutes` to `9999`.
12. **Unbounded Duration / String Exhaustion**: `alice` creates `/users/alice/focusLogs/f2` with `durationMinutes: 5000` or 300-char `subject`.
