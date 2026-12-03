# Setup

## Run the tests

```bash
# server (Python 3.11+, standard library only)
python3 -m unittest discover -s tests -v

# app (Node 22+)
cd app && npm ci && npm run typecheck && npm test
```

## Run the app

```bash
cd app && npm ci
npx expo start --web        # web version in the browser
npx expo start              # Expo Go or a development build on a phone
```

The web version stores its data in the browser (SQLite in WebAssembly). The dev server sends the headers it needs (`metro.config.js`). A static web build (`npm run export:web`, output in `app/dist`) must be served with `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: credentialless`.

## Install the Android app

Every push that touches `app/` is built by GitHub Actions (`.github/workflows/android.yml`). Open this on the phone and install the APK:

https://github.com/maxSHPLmax/GymTracker/releases/download/android/gymtracker.apk

It is debug-signed with the fixed key in `app/keystore/debug.keystore` (a debug key, not a secret), so each build installs over the previous one. Android asks once to allow installs from the browser.

## Install the server on the Pi

The server runs on the Raspberry Pi and is reached only over Tailscale (D12).

```bash
cd ~ && git clone https://github.com/maxSHPLmax/GymTracker.git gymtracker   # or: cd ~/gymtracker && git pull
cd ~/gymtracker && sudo bash deploy/install.sh --backup-dir /mnt/backup
sudo -u gymtracker bash -c 'set -a; . /etc/gymtracker/gymtracker.env; set +a; cd /opt/gymtracker/server && python3 -m gymtracker_server create-user YOURNAME'
sudo bash deploy/check.sh
```

The service listens on `127.0.0.1:8765` only. Give the phone and the web version an HTTPS address inside the tailnet (Android blocks plain http, and an https page cannot call http):

```bash
sudo tailscale serve --bg --https=8443 http://127.0.0.1:8765
```

Update after a change: `cd ~/gymtracker && git pull && sudo bash deploy/install.sh && sudo bash deploy/check.sh` (the service runs from `/opt/gymtracker`, so `git pull` and a restart alone change nothing; the installer takes a backup first and applies migrations).

## Backup and restore

A systemd timer writes a daily online backup to the backup directory (14 kept). Manual: `sudo -u gymtracker /opt/gymtracker/deploy/backup.sh`. Restore: `sudo bash deploy/restore.sh /path/to/gymtracker-YYYYMMDD-HHMMSS.db` (stops the service, keeps the old database aside, verifies the backup).
