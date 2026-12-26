# GymTracker

Track gym visits and exercises with workout and rest timers. Android app plus web version.

**Status:** U0 Foundation, U1 Workout, U6 Week plan, U2 Rest timer, U3 Library, U4 History and progress, U5 Sync, U7 Web hosting, U8 Rest timer tweaks, U9 Cardio, U10 Weekly goal, U13 Languages (English, Polish, Russian) and U14 Rest alert in Vibrate mode are built: plan the week in the Plan tab (one plan per weekday, repeating), open today's planned workout and adjust it before Start, log exercises and sets (warm-ups, body weight, counterweights), rest between sets with a timer per exercise and one warm-up rest for all (a 3-second sound, five vibrations and an Android notification that rings like an alarm, also in Vibrate and Silent mode), finish, repeat last, see the week against your own weekly goal and recent visits on Home, manage the exercise library (own exercises, hide built-in ones, reps-only and timed exercises such as plank, pick several exercises at once), log cardio (nine built-in cardio exercises; time, km, km/h and level or incline, the third of time, distance and speed calculated; no rest timer after cardio), look back in History (month calendar, visit details, repeat any visit) and follow each exercise in Progress (best set, estimated 1RM, chart; for cardio best distance, best speed with pace, longest time). Data stays on the device until you sign in (gear on Home); then it syncs with your own server on the Pi, which also serves the web version on your tailnet. Start with `CLAUDE.md`, then `docs/inception/lifecycle.md` and the newest file in `docs/handover/`.

| Path | Content |
|---|---|
| `CLAUDE.md` | Working rules and process |
| `docs/inception/` | Decision log, design-session instructions, mocks, unit briefs |
| `docs/handover/` | One handover per chat |
| `app/` | Expo app (TypeScript, Expo Router, SDK 58) for Android and web |
| `server/` | Sync server: Python 3.11+, standard library, SQLite |
| `deploy/` | Install, check, backup and restore on the Raspberry Pi |
| `tests/server/` | Server tests (app tests live next to the code in `app/src/**/__tests__/`) |
| `.github/workflows/` | `ci.yml` (tests), `android.yml` (APK build and release) |

## Tests

App (from `app/`):

```powershell
cd app; npm ci; npx tsc --noEmit; npx expo lint; npx jest
```

Server (from the repository root, Python 3.11+, no packages needed):

```powershell
python -m unittest discover -s tests/server -t .
```

GitHub Actions runs both on every push and pull request (`ci.yml`).

## Run the app

```powershell
cd app; npx expo start --web
```

Android: `npx expo run:android` (needs Android Studio), or install the newest APK from GitHub. `android.yml` builds it on every push that touches `app/` and publishes from `main`; the fixed release `android` always holds the newest file:
https://github.com/maxSHPLmax/GymTracker/releases/download/android/gymtracker.apk

The APK is a release-type build signed with Expo's template debug key (D16: no real signing). A debug-type APK has no app code inside and shows "Unable to load script" on a phone, so the workflow builds the release type. The key is the same every time, so a new APK installs over the old one.

Local data: SQLite through `expo-sqlite` on Android and in the browser (WebAssembly, stored in the browser's private file system). The web build needs the headers `Cross-Origin-Embedder-Policy: credentialless` and `Cross-Origin-Opener-Policy: same-origin`; the dev server sets them in `app/metro.config.js`, and any web host must set them too.

`app/patches/` holds a small patch of `expo-notifications` (the rest alert is labelled as an alarm, so Android 16 and newer play it in Vibrate mode, and its five vibrations are started directly); `npm ci` applies it and the APK builds that library from source. Check it when you update the library.

The end-of-rest sound `app/assets/sounds/rest_end.wav` is generated: `node scripts/make-rest-sound.js` (from `app/`).

## Server

Configuration comes from environment variables (see `deploy/gymtracker.env.example`); data lives outside the repository (default `~/.gymtracker`, on the Pi `/var/lib/gymtracker`).

```powershell
$env:GT_DATA_DIR="$HOME\.gymtracker-dev"; $env:GT_PORT="18080"; $env:PYTHONPATH="server"
python -m gymtracker setup
python -m gymtracker serve
```

API (the sync and sign-out calls need `Authorization: Bearer <token>`; a wrong or missing token gives 401):

| Call | Body | Answer |
|---|---|---|
| `GET /api/health` | | `{"ok": true, "schema": N}` |
| `POST /api/signin` | `{username, password}` | `{"token": ...}` or 401 (same answer for any failure) |
| `POST /api/signout` | `{}` | `{"ok": true}` |
| `POST /api/sync/push` | `{changes: [{table, row}]}`, at most 200 | `{"accepted": n, "rejected": [{table, id, reason}]}` |
| `POST /api/sync/pull` | `{cursor, limit}`, cursor 0 at first | `{"changes": [{table, row}], "cursor": n, "more": bool}` |

For the web build on the PC to reach a server, start the server with `GT_ALLOWED_ORIGINS=http://localhost:8081` (the dev server's address).

Web version (U7): with `GT_WEB_DIR` set, every `GET` that is not `/api/...` is answered from that directory (an exported web build): no directory listing, nothing outside the directory, app routes such as `/history` fall back to `index.html`, a missing file with an extension gives 404. Every web answer carries the two headers above plus `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`; hashed files are cached for a year, `index.html` is `no-cache`. Empty `GT_WEB_DIR` means no web, and the API is the same either way. On the web, the Account screen fills in the page's own address as the server.

## Sync rules (U5)

- Everything works offline. The app syncs on start, a few seconds after a change, every 3 minutes while open, on return to the app and on "Sync now"; after a failure it tries again after 30 s, 1, 2 and then every 5 minutes.
- One sync pulls first, then pushes. Each row wins by its `updated_at`: the newer edit wins, an equal time keeps the stored row. A delete is a row with `deleted_at` and follows the same rule, so a later edit elsewhere brings a row back.
- Settings match by key. Only `rest_sound`, `rest_vibrate`, `rest_warmup_s` (U8), `weekly_goal` (U10) and `language` (U13) travel; the first start time, the running rest and the sync state stay on the device.
- Two plan days for the same weekday: the newer one stays, the older one is deleted with its exercises and sets.
- The first sign-in merges both sides; signing in or out never deletes data. The token is kept in Android's secure storage or the browser's storage, never in the database or logs.
- The server keeps each row as the app sent it and never changes it; one account can never read another's rows.

## Pi deploy and backup (owner's step)

On the Pi, from a checkout:

```bash
sudo bash deploy/install.sh --port <free port> --backup-dir /mnt/backup
sudo -u gymtracker env PYTHONPATH=/opt/gymtracker/server GT_DATA_DIR=/var/lib/gymtracker python3 -m gymtracker setup
sudo systemctl enable --now gymtracker gymtracker-backup.timer
sudo bash deploy/check.sh
```

Update after a new version (for example U5, which adds the sync table): `git pull`, then `sudo bash deploy/install.sh` without `--port` (the port is already in `/etc/gymtracker/gymtracker.env`, and `--port` refuses a port that is in use; it copies the code, migrates the database and restarts the service), then `sudo bash deploy/check.sh` (it shows the schema version and the number of synced rows).

Web version on the Pi (U7): `install.sh` sets `GT_WEB_DIR=/var/lib/gymtracker/web` (it adds the line to an existing settings file). Then:

```bash
sudo bash deploy/update-web.sh            # newest gymtracker-web.zip from the fixed release "android"
sudo bash deploy/update-web.sh --rollback # back to the previous build (kept as web.old)
sudo bash deploy/check.sh                 # "Web (U7)": build, page status, headers ok
```

Open `https://<your Pi>.<tailnet>.ts.net:8447/` in a browser on the tailnet and sign in with the same account. Every push to `main` that touches `app/` publishes a new web zip next to the APK; run `update-web.sh` again to take it. It checks the zip before unpacking (no `../` or absolute names, `index.html` present), never touches the database or sign-ins, and needs no restart. `update-web.sh --file <zip>` installs a zip copied by hand.

The service listens on `127.0.0.1` only. Publish it on the tailnet with `tailscale serve` (no public URL, D12). Backups are SQLite online copies to the external drive, daily at 03:30. Restore: `sudo bash deploy/restore.sh <backup file>` (on a fresh Pi run `install.sh --port <port> --no-start` first).
