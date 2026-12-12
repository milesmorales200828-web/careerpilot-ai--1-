# Security Specification & TDD Suite — CareerPilot AI

## 1. Data Invariants

1. **Strict Owner Isolation**: Every user profile (`/users/{userId}`) and every nested resource (`savedJobs`, `roadmaps`, `searches`, `chatMessages`) belongs exclusively to `request.auth.uid == userId`. Cross-user reads, listings, and writes are strictly forbidden.
2. **Email Verification Mandate**: All mutations (`create`, `update`, `delete`) require `request.auth.token.email_verified == true`.
3. **Master Gate Relational Integrity**: Subcollection documents under `/users/{userId}/...` cannot be created unless the parent `/users/{userId}` document exists.
4. **Temporal Integrity**: `createdAt` must equal `request.time` on creation and remain immutable on updates. `updatedAt` must equal `request.time` on updates.
5. **Anti-Shadow-Update & Type Bounds**: Every collection enforces exact `hasAll` and `hasOnly` field allowlists, string length caps, numeric range limits, and bounded array sizes.
6. **No User Enumeration**: Listing `/users` is strictly denied (`allow list: if false`). Subcollection `list` queries explicitly validate `resource.data.userId == request.auth.uid`.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Unauthenticated Profile Read**: Unauthenticated `get(/users/alice)` -> `PERMISSION_DENIED`.
2. **Cross-User PII Read**: Authenticated as `bob`, `get(/users/alice)` -> `PERMISSION_DENIED`.
3. **User Collection Enumeration**: Authenticated as `bob`, `list(/users)` -> `PERMISSION_DENIED`.
4. **Identity Spoofing on Create**: Authenticated as `bob`, `create(/users/bob)` with `userId: "alice"` -> `PERMISSION_DENIED`.
5. **Unverified Email Mutation**: Authenticated as `bob` with `email_verified: false`, `create(/users/bob)` -> `PERMISSION_DENIED`.
6. **Shadow Field Injection**: Authenticated as `bob`, `update(/users/bob)` adding `isAdmin: true` -> `PERMISSION_DENIED`.
7. **Timestamp Forgery on Create**: Authenticated as `bob`, `create(/users/bob)` with backdated `createdAt` != `request.time` -> `PERMISSION_DENIED`.
8. **Immutable Field Tampering**: Authenticated as `bob`, `update(/users/bob)` modifying `createdAt` or `userId` -> `PERMISSION_DENIED`.
9. **ID Poisoning**: Authenticated as `bob`, `create(/users/bob/savedJobs/../../evil)` or 200-char ID -> `PERMISSION_DENIED`.
10. **Denial of Wallet Oversized String**: Authenticated as `bob`, `create(/users/bob/savedJobs/job1)` with 10,000-char `description` -> `PERMISSION_DENIED`.
11. **Unbounded Array Poisoning**: Authenticated as `bob`, `update(/users/bob)` with 150 skills (> 100 limit) -> `PERMISSION_DENIED`.
12. **Orphaned Subcollection Write**: Authenticated as `bob` before `/users/bob` exists, `create(/users/bob/roadmaps/r1)` -> `PERMISSION_DENIED`.
