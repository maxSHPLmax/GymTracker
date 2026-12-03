# Unit U5: Sync

**Status: approved for build (owner: "please implement U5", 3 Dec 2026). Built 3 Dec 2026 on `unit/u5-sync` (D29).**

Decisions: D10 (accounts and sync), D11 (own server), D12 (Pi over Tailscale), D13 (Python and SQLite), D17 (one repo), D20 (Pi port 9999, tailnet HTTPS 8446). Mock: `mocks/v2/Account.html` (account and sync screen, three states; approved, D30). Depends on U0 and the data model of U1 to U4.

## Goal
The phone and the web version show the same data. Everything keeps working offline in the gym; changes travel to the Pi and to the other device when there is a connection. One account, the owner's.

## Reads first
`CLAUDE.md`; `lifecycle.md` D10 to D13 and D20; `units/u0-foundation.md`; `server/gymtracker/` (`server.py`, `auth.py`, `db.py`, migrations) and `tests/server/`; `app/src/store/` (migrations, store, driver) and the Expo docs for the installed SDK for every API used (secure storage, network state, background).

## What to build
1. **Server storage (new migration `0002`):** a generic table for synced rows, one per user, table name and row id, holding the row as JSON, its `updated_at` and `deleted_at`, and a server sequence number that grows with every accepted write. Per-user isolation: one user can never read or write another user's rows. The daily backup already copies the whole database, so it includes this table.
2. **Server API (replaces the empty U0 stubs; same Bearer token):**
   - `POST /api/sync/push {changes: [{table, row}]}` returns `{accepted: n, rejected: [{table, id, reason}]}`. Batches of at most 200 rows.
   - `POST /api/sync/pull {cursor, limit}` returns `{changes: [{table, row}], cursor, more}`; the first call sends cursor 0.
   - Validation: only the known synced tables, rows must have `id`, `created_at`, `updated_at`; unknown fields are kept as sent; a body over the existing size limit is refused. Wrong or missing token stays 401.
3. **Conflict rule (last writer wins per row):** an incoming row replaces the stored one only if its `updated_at` is newer (equal keeps the stored row). A soft delete is a row with `deleted_at` and wins or loses by the same rule, so a later edit on another device can bring a row back. The server never edits row contents.
4. **App sync engine** (pure logic behind an interface, with a fake server for tests): on app start, after local changes (debounced), when the connection returns, and with a "Sync now" button. Push sends local rows with `updated_at` after the last successful push; pull applies rows with the same last-writer-wins rule inside one transaction, parents before children; pulled rows keep their own `updated_at`. Failure of any step changes nothing and is retried later; the app never blocks on the network.
5. **Special cases:** built-in exercises have fixed ids (U1) and sync normally; `settings` rows are unique by key, so they match by key and the newer value wins, and device-only keys (`first_start_at`) never sync **[see open question 3]**; `plan_day` has one live row per weekday, and when two devices created the same weekday, the newer row stays and the older one is soft deleted together with its exercises and sets.
6. **Account screen** (`mocks/v2/Account.html`, reached from a gear icon on Home): server address, user name, password, Sign in and Sign out, the time of the last successful sync, the number of changes waiting, and a plain message when the server cannot be reached ("Tailscale off or server down; your data is safe on this device"). The token is kept on the device only (platform secure storage on Android, browser storage on web) and never logged. Signing out keeps all local data. When the token has expired the app asks to sign in again and loses nothing.
7. **First sign-in with data on both sides:** both sets are merged (union by id, last writer wins); nothing is deleted by signing in.
8. **Docs:** `README.md` API section, the Pi update steps (owner's step: pull, `install.sh`, restart), and a short "sync rules" section.
9. **Tests:** server (push and pull round trip, last-writer-wins, soft delete, per-user isolation, unauthorized, validation, batch limit); app (two simulated devices converge after offline edits on both, interrupted sync resumes, weekday conflict, settings by key, sign out keeps data); Android and web checked.

## Acceptance criteria
1. Sign in on the phone and on the web build; a workout logged on the phone appears on the web after a sync, and the other way round.
2. Edits made offline on both devices converge to the same data after both sync; for the same row the newer edit wins.
3. A deleted visit disappears on the other device; a row edited later elsewhere comes back.
4. With the server unreachable the app works as before and shows the waiting changes; after the connection returns they are sent without user action.
5. Wrong password and a missing or expired token never reveal anything and never delete local data.
6. A second account (created by the owner with `setup`) cannot see the first account's rows (server test).
7. Typecheck, lint, app and server tests pass in CI; the server on the Pi starts after the owner's update and `deploy/check.sh` passes.

## May touch
`server/`, `deploy/` (check script only), `tests/server/`, `app/src/` (sync engine, account screen, store additions, one new migration only if needed), `app/src/**/__tests__/`, `README.md`, the build record row in `lifecycle.md`.

## Left out
Web hosting on the Pi (open question 1), public sign-up, Google login, push notifications or real-time updates, a conflict resolution screen, export and import, sharing between accounts, end-to-end encryption.

## Reserved IDs
Build record: D29. Answers to the open questions: D30. Next free after this: D31.

## Open questions
1. Web version: where is it served from? The web build needs the headers `Cross-Origin-Embedder-Policy: credentialless` and `Cross-Origin-Opener-Policy: same-origin`, and the phone and browser must reach the server over the tailnet. Proposed: a separate small unit U7 (the Pi service also serves the web build on the same address, so no CORS), and U5 is tested against the development web server with `GT_ALLOWED_ORIGINS`. Until U7 the web version is not reachable outside the PC. **Answered: as proposed (owner, 3 Dec 2026, D30).**
2. The account screen mock: drawn and approved as `mocks/v2/Account.html`. **Answered: as proposed (owner, 3 Dec 2026, D30).**
3. Which settings sync: proposed `rest_sound` and `rest_vibrate` sync; `first_start_at` and notification permission state stay on the device. **Answered: as proposed (owner, 3 Dec 2026, D30).**
4. The phone needs Tailscale running to reach the Pi (D12). Proposed: no change, the app only shows the plain message when the server is unreachable. **Answered: as proposed (owner, 3 Dec 2026, D30).**

## Builder notes
- Server: migration `0002_sync.sql` (`sync_row`: user, table, row id, JSON, `updated_at`, `deleted_at`, `seq`), `server/gymtracker/sync.py` (push and pull), routes in `server.py`. Settings rows are stored by key (`key:<name>`). Pull pages hold at most 500 rows (default 200). `deploy/check.sh` also prints the number of synced rows.
- App: `app/src/sync/` (`engine.ts` pure logic, `http.ts`, `service.ts` triggers and status, `token-store.ts` for web, `token-store.native.ts` with `expo-secure-store` for Android, `account-view.tsx`), route `/account`, gear on Home. `Store.putRemote` and `Store.columnsOf` write pulled rows with their own timestamps. No app migration: the sync state lives in device-only settings keys (`sync_cursor`, `sync_push_mark`, `sync_last_at`, `sync_server`, `sync_user`, `sync_expired`).
- A sync pulls all pages first, applies them in one transaction (parents first; a row whose parent is missing is skipped with a warning), resolves duplicate weekdays, then pushes in batches of 200. The push mark moves only after every batch went through, and never past the device's clock, so a row pulled from a device whose clock runs ahead cannot hide later local edits. Rows pulled from another device are sent back once (the server keeps its copy; harmless).
- Settings that travel: only `rest_sound` and `rest_vibrate` (D30). The running rest (`rest_state`) also stays on the device; it was not named in question 3 and only makes sense on the device that runs it.
- "When the connection returns" is done by retrying after a failure (30 s, 1, 2, then every 5 minutes) plus a sync every 3 minutes and on return to the app. No network-state package was added: with Tailscale a network can be up while the server is not reachable, so a retry is the honest test.
- Signing in always merges (pull everything, send everything once). A token refused by the server (expired) is removed and the screen asks to sign in again; local data and the waiting changes stay.
- Clock: last writer wins compares the devices' clocks. A device with a wrong clock can win or lose against the true order of edits.
- Not verified: Android (secure storage, sync in the APK against the Pi over Tailscale), the Pi update, and the web build reaching the Pi (U7). Checked: server and app tests, and in the browser against a local test server (sign in with a wrong and a right password, sync, the server stopped, the waiting changes sent by themselves after it came back, sign out keeps data).
