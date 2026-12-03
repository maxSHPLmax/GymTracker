# Unit U0: Foundation

**Status: approved for build (owner: "please implement U0", 3 Dec 2026).**

Decisions: D10 (accounts and sync), D11 (own server), D12 (Pi over Tailscale), D13 (Python and SQLite server), D14 (Expo app), D15 (mocks approved as direction). Mocks: the five approved V1 mocks (Home, Active workout, Add exercise, History, Exercise progress); U0 builds no screen from them.

## Goal
A runnable empty product: an Expo app (Android and web) with navigation, theme and a local database, and a Python server on the Pi with accounts and an empty sync endpoint. No workout features yet (U1 onward).

## Reads first
`CLAUDE.md`; `lifecycle.md` sections 3 and 4 and the decision log; for Expo, the docs for the installed SDK version (the scaffold's `AGENTS.md` says so).

## What to build
1. **App skeleton** in `app/` : Expo with Expo Router, TypeScript, four tabs (Home, History, Exercises, Progress) as empty screens, the dark theme and tokens from the mocks, runs on Android and in the browser.
2. **Local store:** SQLite on Android, a web-compatible store in the browser, behind one interface. Tables: exercise, workout, workout_exercise, set, settings. Every row has a UUID, `updated_at` and `deleted_at` (soft delete), so sync can be added without a rewrite. Numbered migrations and a schema version.
3. **Server skeleton** in `server/`: Python 3.11+, standard library first; SQLite; endpoints for sign-in and an empty `sync` pull and push; passwords hashed with `hashlib.scrypt`; sessions by token; one user created on first run. Config and data live outside the repository.
4. **Deploy and backup scripts** for the Pi in `deploy/`, in the style of DMCockpit (install, check, SQLite online backup, restore). Reachable over Tailscale only; no public URL.
5. **Tests:** local store migrations on an empty database and on the previous version; server sign-in (wrong password never reveals whether the user exists), token required for sync; the test commands go in `README.md`.

## Acceptance criteria
1. The app starts on Android and in the browser and shows the four empty tabs in the mock theme.
2. A row written to the local store survives an app restart and has a UUID, `updated_at` and `deleted_at`.
3. Migrations run on an empty database and on the previous schema version.
4. The server starts on the Pi, creates the first user, rejects a wrong password and an unauthenticated sync call.
5. Backup, then restore on a fresh machine, gives an identical server database.
6. No secrets in the repository; fixtures are synthetic.

## May touch
`app/`, `server/`, `deploy/`, `tests/`, `README.md`, `.gitignore`, the build record row in `lifecycle.md`.

## Left out
Any workout, exercise or timer screen; real sync logic (U5); export and import; Google login; notifications.

## Reserved IDs
Build record: D19. Next free after this: D20.

## Open questions
1. Builds run on GitHub Actions (D16); signing is not needed (owner, 2 Dec 2026). Reference: the owner's `Electricity_Consumption_App` workflows (`android.yml`, `ci.yml`). Its pattern is reused: a debug build with a fixed key (so each build installs over the previous one), published as a release `apk-<run>` plus a fixed release `android` that always holds the newest APK (a stable download address for the phone), a build-only check on pull requests, `contents: write` only for the release step, no secrets, and a separate `ci.yml` that runs the tests (Python 3.13 on the Pi). Difference for U0: the app is Expo, so the workflow first runs `expo prebuild` (or the builder commits no `android/` folder, per `.gitignore`) and then `gradle assembleDebug`. The builder records the exact steps and the fixed-key setup here. Testing in Expo Go and a development build is allowed meanwhile.
   **Builder, 3 Dec 2026:** done as `.github/workflows/android.yml`: `npm ci`, `npx expo prebuild --platform android --no-install` (CI=1), JDK 17, `./gradlew assembleRelease` (fix 1, 3 Dec 2026: the debug APK has no JavaScript bundle and showed "Unable to load script" on the phone; the release variant embeds it and Expo's template signs it with the same debug keystore), then a separate job with `contents: write` publishes `apk-<run>` and updates the fixed release `android` (`gymtracker.apk`). Fixed key: the `debug.keystore` that Expo's prebuild template generates is the same file on every run, so builds install over each other; nothing is committed. Builds on every push that touches `app/` and on pull requests; only `main` publishes. `ci.yml` runs the server tests on Python 3.13, the deploy script dry run, and the app's typecheck, lint, Jest tests and web export on Node 24.
2. Does the Pi already have a free port? (Python 3.13 runs on the Pi for the electricity app; confirm for this server.) The builder reports and does not guess.
   **Builder, 3 Dec 2026: still open.** The server has no default port: `GT_PORT` must be set, and `deploy/install.sh` needs `--port` on the first install and refuses a port that is in use. The owner picks the port at deploy time.
3. Repository layout: closed by D17, one repo with `app/` and `server/`.
