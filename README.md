# GymTracker

Track gym visits and exercises with workout and rest timers. Android app plus web version.

**Status:** U0 Foundation, U1 Workout, U6 Week plan, U2 Rest timer and U4 History and progress are built: plan the week in the Plan tab (one plan per weekday, repeating), open today's planned workout and adjust it before Start, log exercises and sets (warm-ups, body weight, counterweights), rest between sets with a timer per exercise (sound, vibration and an Android notification), finish, repeat last, see the week and recent visits on Home, look back in History (month calendar, visit details, repeat any visit) and follow each exercise in Progress (best set, estimated 1RM, chart). Data stays on the device; sync is U5. Start with `CLAUDE.md`, then `docs/inception/lifecycle.md` and the newest file in `docs/handover/`.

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

## Server

Configuration comes from environment variables (see `deploy/gymtracker.env.example`); data lives outside the repository (default `~/.gymtracker`, on the Pi `/var/lib/gymtracker`).

```powershell
$env:GT_DATA_DIR="$HOME\.gymtracker-dev"; $env:GT_PORT="18080"; $env:PYTHONPATH="server"
python -m gymtracker setup
python -m gymtracker serve
```

API (U0): `GET /api/health`, `POST /api/signin`, `POST /api/signout`, `POST /api/sync/pull`, `POST /api/sync/push` (the sync calls need `Authorization: Bearer <token>` and return empty results until U5).

## Pi deploy and backup (owner's step)

On the Pi, from a checkout:

```bash
sudo bash deploy/install.sh --port <free port> --backup-dir /mnt/backup
sudo -u gymtracker env PYTHONPATH=/opt/gymtracker/server GT_DATA_DIR=/var/lib/gymtracker python3 -m gymtracker setup
sudo systemctl enable --now gymtracker gymtracker-backup.timer
sudo bash deploy/check.sh
```

The service listens on `127.0.0.1` only. Publish it on the tailnet with `tailscale serve` (no public URL, D12). Backups are SQLite online copies to the external drive, daily at 03:30. Restore: `sudo bash deploy/restore.sh <backup file>` (on a fresh Pi run `install.sh --port <port> --no-start` first).
