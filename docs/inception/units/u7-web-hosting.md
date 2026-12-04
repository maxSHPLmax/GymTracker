# Unit U7: Web hosting on the Pi

**Status: approved for build (owner: "please implement U7", 3 Dec 2026). Built 3 Dec 2026 on `unit/u7-web-hosting` (D33).**

Decisions: D1 (Android app plus a web version), D12 (Pi over Tailscale, no public URL), D13 (Python server), D20 (tailnet port 8447), D30 (web hosting is a separate unit). No new screens; the web app is the same app. Depends on U5.

## Goal
Open the GymTracker web version in any browser on your tailnet, at the same address as the sync server (`https://max.tail047eb9.ts.net:8447/`), with the same account and the same data. No separate web server, no public URL.

## Reads first
`CLAUDE.md`; `lifecycle.md` D12, D20, D30; `README.md` (web headers, Pi deploy); `server/gymtracker/server.py` and `config.py`; `deploy/install.sh`, `deploy/check.sh`; `.github/workflows/ci.yml` (it already runs `npx expo export --platform web`); `app/src/sync/` (server address handling).

## What to build
1. **Static files from the server:** `GET` requests that are not `/api/...` are answered from a web directory (new setting `GT_WEB_DIR`, default `/var/lib/gymtracker/web` on the Pi, empty means web off). Standard library only, no directory listing, no path outside the directory, correct content types (including `.wasm`, `.js`, `.json`, `.png`, `.ttf`), unknown paths fall back to `index.html` for Expo Router routes, a missing file with an extension gives 404.
2. **Headers on every web response:** `Cross-Origin-Embedder-Policy: credentialless` and `Cross-Origin-Opener-Policy: same-origin` (needed by the browser SQLite), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and caching: long cache for hashed asset files, `no-cache` for `index.html`. The API answers stay as they are.
3. **Same-origin sign-in:** on web the Account screen preselects the address the page was loaded from (the user only types user name and password); the address field stays editable. The web token is kept in browser storage (documented; no secure storage exists there).
4. **Getting the build onto the Pi** (no Node on the Pi): CI publishes the web build as `gymtracker-web.zip` to the fixed release (next to `gymtracker.apk`) on every push to `main`; a new `deploy/update-web.sh` (root) downloads it, unpacks it to a new directory, swaps it in atomically and keeps the previous one for one rollback. `install.sh` creates the web directory and sets `GT_WEB_DIR`. Nothing is installed from the network except this one release file, and its source is this repository's release page.
5. **`deploy/check.sh`:** prints whether web is on, the date of the installed web build and whether `/` answers with the headers.
6. **Tests:** server (file serving, content types, path traversal refused, fallback, 404 for a missing asset, headers, API unaffected, web off when the directory is unset); deploy dry run; the web build opens with the real headers in a browser against a local test server and signs in; Android is unchanged.
7. **Docs:** README (web address, update steps, rollback), the Pi steps for the owner.

## Acceptance criteria
1. After the owner's update on the Pi, `https://max.tail047eb9.ts.net:8447/` shows the GymTracker web app in a browser on the tailnet, and the browser database works (data survives a reload).
2. Signing in on the web shows the data the phone synced; a workout logged on the web appears on the phone after a sync, and the other way round.
3. `../` and encoded path tricks never leave the web directory; the API and its error answers are unchanged.
4. `update-web.sh` can be run twice and can roll back to the previous build; the data and sign-ins stay.
5. The Funnel stays off: the address is not reachable from outside the tailnet.
6. Typecheck, lint, app and server tests pass in CI; the release holds both `gymtracker.apk` and `gymtracker-web.zip`.

## May touch
`server/`, `deploy/`, `tests/server/`, `.github/workflows/` (publish the web zip), `app/src/sync/` and the account screen (preselect the origin on web only), `README.md`, the build record row in `lifecycle.md`.

## Left out
A public URL or Funnel, a custom domain, an installable web app (PWA) and offline web caching, push notifications on web, other sign-in methods, rest notifications on web (D26).

## Reserved IDs
Build record: D33. Answers to the open questions: D34. Next free after this: D35.

## Open questions
1. Source of the web build on the Pi: proposed as written (CI publishes `gymtracker-web.zip`, `update-web.sh` downloads it). Alternative: the owner copies the build from the PC by hand each time. **Answered: as proposed (owner's "please implement U7", 3 Dec 2026, D34).**
2. Should the web version be reachable from outside the tailnet (public Funnel)? Proposed: no (D12). **Answered: as proposed (owner's "please implement U7", 3 Dec 2026, D34).**
3. Web token in browser storage (an attacker with access to the browser profile could use it). Proposed: accepted for a personal tailnet-only app; sign-in expires after the server's session days. **Answered: as proposed (owner's "please implement U7", 3 Dec 2026, D34).**

## Builder notes (3 Dec 2026)
- Server: `server/gymtracker/web.py` resolves a path (strict URL decoding, NUL, backslash, `..`, `.` and dot-file parts refused, the resolved path must stay inside the directory) and gives the headers; `server.py` serves non-API `GET` and `HEAD` from it before the API dispatch. A web 404 is plain text; the API answers are unchanged. Hashed files (`/_expo/static/...` or a 16+ hex hash in the name) get `max-age=31536000, immutable`; everything else, `index.html` included, gets `no-cache`.
- The swap in `update-web.sh` is two renames (`web` to `web.old`, `web.new` to `web`), not one atomic step: for a moment there is no `web` directory and a request gets a 404. Acceptable for one user; reload the page.
- The web zip is built in `android.yml` (same run as the APK) and holds `build.txt` (run number, branch, commit, time), which `check.sh` shows.
- CI runs `update-web.sh` for real with synthetic zips: install twice, a zip with `../evil.txt` refused, rollback, dry run.
- Checked locally: the exported web build served by the server on 127.0.0.1 with the real headers; the browser database works (data and sign-in survive a reload, a deep link such as `/account` opens), the Account screen fills in the page's address, sign-in and sync with a synthetic account. Not checked: the Pi itself, `tailscale serve` with the web build, phone and web syncing with each other (acceptance 1, 2 and 5 are the owner's check after the update).
- Owner check on the Pi (4 Dec 2026): "works" after the update to release 37.
