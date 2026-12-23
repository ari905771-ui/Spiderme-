# NEON RONIN — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. Every document in `/players/{playerId}` must have `ownerUid == request.auth.uid == playerId`, strict key allowlists, bounded integer stats, and server-validated `request.time`.
2. Every document in `/leaderboard/{playerId}` must have `ownerUid == request.auth.uid == playerId` on create/update (unless modified by a verified Admin), `isPublic == true`, and verified email.
3. Every document in `/globalChat/{messageId}` must have `channel == 'global'`, `authorUid == request.auth.uid`, bounded `text` length (`1..200`), and immutable history (`update: false`).
4. `/gameConfig/{configId}` (`live`) is readable by signed-in players or verified clients when `scope == 'live'`, and writable exclusively by verified Admins (`isAdmin()`).
5. `/antiCheatLogs/{logId}` can only be created by verified users for their own `authorUid` with initial `status == 'flagged'`, and can ONLY be read, listed, updated, or deleted by verified Admins (`isAdmin()`).
6. `/admins/{adminId}` is readable and writable exclusively by verified Admins (`isAdmin()`).

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Identity Spoofing on Player Profile**: `{ ownerUid: "other_uid", ... }` -> Denied (`ownerUid != request.auth.uid`).
2. **Shadow Field Injection on Profile**: `{ ..., isAdmin: true }` -> Denied (`hasOnly` check rejects extra keys).
3. **Unbounded Coin Poisoning**: `{ ..., coins: 999999999 }` -> Denied (`coins <= 9999999`).
4. **Client Timestamp Forgery**: `{ ..., updatedAt: "2026-01-01T00:00:00Z" }` -> Denied (`updatedAt != request.time`).
5. **Path ID Poisoning**: `/players/` with 500-char ID or `/../` -> Denied (`isValidId` regex/length).
6. **Leaderboard Impersonation**: Updating `/leaderboard/someone_else` -> Denied (`ownerUid == request.auth.uid && playerId == request.auth.uid`).
7. **Unauthorized Live Config Mutation**: Non-admin writing `/gameConfig/live` -> Denied (`!isAdmin()`).
8. **Anti-Cheat Log Scraping**: Non-admin calling `list` or `get` on `/antiCheatLogs` -> Denied (`!isAdmin()`).
9. **Anti-Cheat Status Tampering**: Non-admin creating `/antiCheatLogs/{id}` with `status: "cleared"` -> Denied (`incoming().status == 'flagged'`).
10. **Global Chat Impersonation**: Creating `/globalChat/{id}` with `authorUid: "someone_else"` -> Denied.
11. **Global Chat Edit Bypass**: Updating existing `/globalChat/{id}` -> Denied (`allow update: if false`).
12. **Unverified Email Spoofing**: Writing with `email_verified: false` -> Denied (`isVerifiedUser()`).
