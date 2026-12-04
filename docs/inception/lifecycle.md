# Inception: Gym tracker

Status: **draft 0.1, 2 December 2026**. Nothing here is built. Everything marked *proposed* needs the owner's decision.

## 1. Purpose

One personal tool to track gym visits: what was trained, sets with weight and reps, and timers for the workout and the rest between sets. It runs as an Android app and as a web version.

## 2. Users and platforms

| Topic | State |
|---|---|
| Users | The owner. More users only if sync with accounts is chosen (O1). |
| Platforms | Android app and web version (owner, D1). iOS not planned, kept possible. |
| Stack | App: Expo (React Native, TypeScript) (D14). Server: Python with SQLite on the Raspberry Pi over Tailscale (D12, D13). |
| Data | Accounts and sync from the start (D10). Backend **[TBD]** (O6). |
| Code | *Proposed* (O3): a new private GitHub repository; local checkout under `D:\Projects\`. |

## 3. Core entities (proposed)

| Entity | Fields |
|---|---|
| Exercise | name, muscle group, equipment, type (weight and reps, reps only, time), custom or built-in |
| Workout (gym visit) | start, end, duration, notes, optional template it came from |
| Workout exercise | exercise, order, notes |
| Set | weight, reps (or time), done mark, set type (warm-up, normal) **[TBD]** |
| Template (routine) | name, ordered exercises with target sets and reps **[TBD]**, see O5 |
| Settings | default rest time, units (kg or lb), sound and vibration |

## 4. Proposed MVP features (V1)

1. **Start a visit.** One button; a running workout timer; resume after the app was closed.
2. **Log exercises and sets.** Add an exercise from the library; add sets (weight × reps); mark a set done; the previous values of that exercise are shown as a hint.
3. **Rest timer.** Starts when a set is marked done; default 90 s, ±15 s while running, skip; sound and vibration at the end, also when the screen is off (Android notification).
4. **Exercise library.** Built-in list plus own exercises.
5. **History.** Past visits by date, each with its exercises and sets.
6. **Progress per exercise.** Best set, estimated 1RM, volume over time as a chart.

Later candidates (not in V1): templates or routines (O5), body weight, calendar of visits, statistics (visits per week), export and import (CSV), sync and accounts (O1), plate calculator, interval or circuit timer.

## 5. Proposed units

| Unit | Content | Depends on |
|---|---|---|
| U0 Foundation | Expo app skeleton for Android and web, local store, Python server skeleton on the Pi with accounts, tests (brief: `units/u0-foundation.md`, proposed) | D10 to D14 |
| U1 Workout | Start, log exercises and sets, finish (mock 1, 2; brief: `units/u1-workout.md`, proposed) | U0 |
| U2 Rest timer | Rest timer with sound, vibration, notification (mock `mocks/v2/RestTimer.html`; brief: `units/u2-rest-timer.md`, built, D25) | U1 |
| U3 Library | Exercise library and own exercises (mocks `v1/Library.dc.html`, `v2/Library.html`; brief: `units/u3-library.md`, built, D31) | U0 |
| U4 History and progress | History list, visit details, progress per exercise (mocks `v1/History.dc.html`, `v1/Progress.dc.html`, `v2/HistoryDetails.html`; brief: `units/u4-history-progress.md`, built, D27) | U1 |
| U6 Week plan | Plan tab, plan a week, open today's planned workout, Start (mock `mocks/v2/Plan.html`; brief: `units/u6-week-plan.md`, built, D24) | U1 |
| U9 Cardio | Cardio group, equipment and exercises; set with time, distance, level; history and progress (brief: `units/u9-cardio.md`, built, D38) | U3 |
| U8 Rest timer tweaks | Warm-up rest 1 min and editable, longer end sound (brief: `units/u8-rest-tweaks.md`, built, D36) | U2 |
| U7 Web hosting | The Pi serves the web build at the same address as the API (brief: `units/u7-web-hosting.md`, built, D33) | U5 |
| U5 Sync | Push and pull between app and server, conflict rule, offline queue, account screen (mock `mocks/v2/Account.html`; brief: `units/u5-sync.md`, built, D29) | U0, U1 |

## 6. Decision log

| ID | Decision |
|---|---|
| D1 | The product is a gym tracker for gym visits and exercises with timers, as an Android app plus a web version (owner, 2 Dec 2026). |
| D2 | The project follows the DMCockpit process: decisions with IDs in this log, every screen as a mock first, a build only after "please implement" for a unit with an approved brief, small units with tests and a short report, handovers (owner, 2 Dec 2026). |
| D3 | The first prototype started before D2 is stopped and not used; building starts from U0 after approval (design session, 2 Dec 2026). |

| D4 | **Superseded by D14.** Was: provisional Expo stack. |
| D5 | **Superseded by D10.** Was: device-only V1. |
| D6 | **Provisional (O4).** Weights in kg with a setting for lb. Not confirmed (design session, 2 Dec 2026). |
| D7 | **Provisional (O5); the plan in D23 is a partial replacement, reusable named templates stay out.** No templates in V1; "repeat last workout" instead. Not confirmed (design session, 2 Dec 2026). |
| D8 | Repository: private GitHub repo `GymTracker` on the owner's account (O3 resolved as a new repository); local folder `D:\Projects\GymTracker` beside `D:\Projects\dmcp` (design session on the owner's instruction, 2 Dec 2026). |
| D9 | Five draft mocks (Home, Active workout with rest timer, Add exercise, History, Exercise progress) are drawn and wait for the owner's review; none is approved yet (design session, 2 Dec 2026). |

| D10 | **O1 answered (owner, 2 Dec 2026): accounts and sync from the start.** Phone and web show the same data through a login and a cloud database. Backend, login method and offline behaviour are still open (O6 to O8). Replaces D5. |
| D11 | **O6 answered (owner, 2 Dec 2026): own small server** for accounts and sync, instead of Supabase or Firebase. The owner hosts, secures and backs it up. Hosting place, server technology and API style are open (O9 to O11). |
| D12 | **O9 answered (owner, 2 Dec 2026): the sync server runs on the Raspberry Pi, reached over Tailscale** (private, no public URL), as DMCockpit does. Consequence: the phone needs Tailscale to sync, and the web version is reachable only through it. Syncing must therefore tolerate being offline (O7). |
| D13 | **O10 answered (owner, 2 Dec 2026): the sync server is Python with SQLite**, like DMCockpit (standard library first, third-party packages behind adapters, deploy and backup as on the Pi). The app and server share no code; the API contract is written in the unit briefs. |
| D14 | **O2 answered (owner, 2 Dec 2026): the app is Expo (React Native, TypeScript)**, one codebase for Android and web. Replaces provisional D4. |
| D15 | **The five draft mocks (D9) fit the owner's idea (owner: "your mocks fit my idea", 2 Dec 2026).** Approved as the direction for V1 screens, as a mock approval only: no build starts, and screen details can still change in unit briefs. Mocks: Home, Active workout with rest timer, Add exercise, History, Exercise progress. |
| D16 | **Builds run on GitHub (owner: "build using github", 2 Dec 2026).** The repo stays on GitHub (D8) and GitHub Actions builds and tests the Android app and the web version. GitLab is not used. Release signing is not needed (owner, 2 Dec 2026): the APK is for the owner's own phone, so a debug-signed APK is enough and there is no Play Store release for now. How the APK is built in Actions (EAS or local Gradle) is **[TBD]**, see the U0 brief. |
| D17 | **One repository for app and server (owner: "as you propose", 3 Dec 2026):** `GymTracker` holds `app/` (Expo) and `server/` (Python) side by side. The mocks need no changes for now (owner, 3 Dec 2026). |
| D18 | **Delegation (owner, 3 Dec 2026):** the owner only aligns on the inception (design, mocks, unit briefs). After "Looks good" Claude commits the mock; after "please implement" Claude does the rest: approves the brief, builds, tests, merges to `main` and pushes. Deploy to the Pi, anything outside GitHub, deleting data, spending money and changes to the hard rules stay with the owner. `CLAUDE.md` step 5 and `design-session.md` updated; replaces the "owner merges" rule. |
| D19 | **Build record U0 Foundation (owner: "please implement U0", 3 Dec 2026; built 3 Dec 2026 on `unit/u0-foundation`).** App in `app/` (Expo SDK 58, Expo Router, four empty tabs in the mock theme), local store over `expo-sqlite` on Android and web (five tables with UUID, `updated_at`, `deleted_at`; migrations by `PRAGMA user_version`), server in `server/` (Python standard library, SQLite, scrypt, session tokens, empty sync pull and push), Pi scripts in `deploy/`, GitHub Actions `ci.yml` and `android.yml`. Open: the Pi port (U0 open question 2). Not verified: the app on an Android device. |
| D20 | **Pi deployment of the sync server (owner ran the install, 3 Dec 2026).** `GT_PORT` is 9999 on the Pi (closes U0 open question 2; 8765 belongs to the owner's Mimika backup server and must stay untouched). Published on the tailnet only at HTTPS port 8447 (`sudo tailscale serve --bg --https=8447 9999`); the first choice, 8446, turned out to forward to another app of the owner (127.0.0.1:8097), which made the app's sign-in fail with "The server sent no session", so 8446 stays untouched; the account exists, the database is at schema 1 and the daily backup timer is on. One mishap: the first `tailscale serve` command pointed :8443 at the Mimika port and replaced its public (Funnel) entry; the owner restored it the same day with `tailscale funnel --https=8443`. Rule for later: before any `tailscale serve` or `funnel` command, run `tailscale serve status` and use a port that is not listed. |
| D21 | **Build record U1 Workout (owner: "please implement U1", 3 Dec 2026; built 3 Dec 2026 on `unit/u1-workout`).** Home tab (start or resume, repeat last, this week with goal 3, recent visits with duration, sets and volume; long press deletes a visit), Active workout route (editable name, running time from `started_at`, sets with previous values, kg with minus for counterweights, reps, done, warm-up, add and remove), minimal Add exercise (search and create by name). Store migrations 2 (`set_type`, workout `name`) and 3 (30 built-in exercises with fixed UUIDs). Rules as D22; builder choices listed under "Builder notes" in `units/u1-workout.md`. Tests: 34 app tests (store and screen). Checked in the browser; Android by the CI APK build. |
| D22 | **U1 rules (owner, 3 Dec 2026, "ok" to the proposals).** Seed about 30 common exercises by migration; empty weight means body weight ("BW", counts 0 in volume); negative weight allowed for counterweight machines (counts 0 in volume, least assistance is the best set); weekly goal fixed at 3; warm-up set type via migration 2, excluded from volume. Details in `units/u1-workout.md`. |
| D23 | **Week plan (owner, 3 Dec 2026: asked for a plan for a week, editable for today; approved the mock `mocks/v2/Plan.html` with "PC mock looks good").** A new Plan tab holds one plan per weekday (a workout or a rest day) with exercises, target sets, kg and reps. Home on a planned day offers today's workout; opening it does not start the timer, Start does. Today's workout is a copy: edits change today only, "Save to plan" also updates the weekday. **Confirmed by the owner for now (4 Dec 2026: "for now is ok"):** the plan is one repeating week, not one plan per calendar week (recommended; the owner approved the mock without answering the question; "copy last week" can come later). New unit U6, brief `units/u6-week-plan.md`. |
| D24 | **Build record U6 Week plan (owner: "please implement U6", 3 Dec 2026; built 3 Dec 2026 on `unit/u6-week-plan`).** Plan tab (Monday to Sunday, a workout or a rest day, repeating every week), day editor (name, exercises in order with up and down, target sets with warm-up, BW and negative kg), Home "Today's plan" card with "Open today's workout" and planned days in the week strip, and today's workout before Start (no clock, done marks disabled, Start, Save changes to the weekday's plan, Discard). Store migration 4 (`plan_day`, `plan_exercise`, `plan_set`; workout `status` and `plan_day_id`). Open questions taken as recommended: one repeating week (still **Provisional**, D23), no time estimate, U6 before U2. Builder choices under "Builder notes" in `units/u6-week-plan.md`. Tests: 52 app tests. Checked in the browser; Android by the CI APK build. |
| D25 | **Build record U2 Rest timer (owner: "please implement U2", 3 Dec 2026; built 3 Dec 2026 on `unit/u2-rest-timer`).** Ticking a set starts the exercise's rest (own time per exercise, default 1:30, warm-up 0:45); rest bar with −15, +15 and Skip; green "rest over" bar naming the next set with Dismiss; sound and vibration once at the end; rest time sheet from the chip on the exercise card with the global sound and vibration switches. Android: quiet "Resting" notification with +15 s and Skip and an end notification at the exact time; permission asked at the first rest. Web: countdown and the page title. Store migration 5 (`exercise.rest_s`). Open questions taken as recommended and still **Provisional**: warm-up rest 0:45, bundled synthetic beep. Builder notes in `units/u2-rest-timer.md`. Tests: 66 app tests. Checked in the browser; Android by the CI APK build only (notifications not checked on a device). |
| D26 | **Rest timer (owner, 3 Dec 2026: "PC variant is better. I need to set rest time separately for each exercise").** Mock `mocks/v2/RestTimer.html` approved. Each exercise has its own rest time (default 1:30), set from a chip on the exercise card and used everywhere, the plan included; sound and vibration are global switches on the same sheet; no separate Settings screen. Rest bar, "rest over" state and Android notification as in the mock. Unit U2, brief `units/u2-rest-timer.md`. Build record D25 is reserved there. |
| D27 | **Build record U4 History and progress (owner: "please implement U4", 3 Dec 2026; built 3 Dec 2026 on `unit/u4-history-progress`).** History tab (month calendar with trained days, previous and next month, visits of the month with "New best"), visit details (done sets with warm-ups marked, duration with start and end time, volume, New best 1RM per exercise, Rename, Delete visit, Repeat this workout), Progress tab (trained exercises, newest first, search, headline number) and the exercise page (three numbers, chart with views and range, recent sessions). Estimated 1RM by Epley; warm-ups and undone sets never count. Chart drawn with `react-native-svg`. No migration. Builder notes in `units/u4-history-progress.md`. Tests: 86 app tests. Checked in the browser; Android by the CI APK build. |
| D28 | **U4 rules (owner, 3 Dec 2026: "looks good. 2-4 ok").** Mock `mocks/v2/HistoryDetails.html` (visit details, exercise picker) approved. "New best" tag = a visit with a new best estimated 1RM for any exercise (the first time does not count); charts drawn with `react-native-svg`, no chart library; timed exercises show best time instead of 1RM. Details in `units/u4-history-progress.md`. |
| D29 | **Build record U5 Sync (owner: "please implement U5", 3 Dec 2026; built 3 Dec 2026 on `unit/u5-sync`).** Server: migration 0002 (`sync_row`), push (at most 200 rows, last writer wins per row, settings by key, unknown fields kept) and pull (cursor, pages, `more`), per-user isolation. App: sync engine (pull then push, parents first, one transaction, one live plan day per weekday), account screen from a gear on Home (sign in, last sync, changes waiting, Sync now, Try again, Sign out, expired session), token in Android secure storage (`expo-secure-store`) or browser storage, sync on start, after changes, every 3 minutes, on return and after failures with a growing pause. Synced settings: `rest_sound`, `rest_vibrate`. Builder notes in `units/u5-sync.md`. Tests: 31 server tests, 92 app tests. Checked in the browser against a local test server; Android and the Pi not checked. |
| D30 | **U5 rules (owner, 3 Dec 2026: "ok" to the proposals).** Mock `mocks/v2/Account.html` approved. Web hosting on the Pi becomes a separate later unit U7; U5 is sync only and is tested against the development web server. Settings `rest_sound` and `rest_vibrate` sync, device-only keys do not. With Tailscale off the app shows "cannot reach the server" and keeps working. Details in `units/u5-sync.md`. |
| D31 | **Build record U3 Library (owner: "please implement U3", 3 Dec 2026; built 3 Dec 2026 on `unit/u3-library`).** Exercises tab (search, group chips, A to Z with group, equipment and rest; own exercises tagged, hidden ones dimmed), exercise page and form (name, muscle group, equipment, type, rest time, last result; own exercises edited and removed, built-in ones change only rest time and are hidden), Add exercise picker (Recent, All A to Z, multi-select added in the order picked, "+ New"), reps-only and timed set rows (m:ss, stored as seconds) in the workout and the plan. Store migration 6 (`exercise.hidden_at`, `plan_set.duration_s`, equipment for the built-in exercises, Push-up reps only, Plank added). Open questions 2 and 3 built as proposed (D32). Builder notes in `units/u3-library.md`. Checked in the browser; Android by the CI APK build. |
| D32 | **Library mock (owner, 3 Dec 2026: "looks good").** `mocks/v2/Library.html` (Exercises tab, exercise form) approved for U3. Hiding built-in exercises instead of deleting them, and the equipment list, stay as proposed in `units/u3-library.md` until the owner changes them. |
| D33 | **Build record U7 Web hosting (owner: "please implement U7", 3 Dec 2026; built 3 Dec 2026 on `unit/u7-web-hosting`).** The server serves the web build from `GT_WEB_DIR` for every non-API `GET` (no listing, no path outside the directory, route fallback to `index.html`, 404 for a missing asset) with COEP, COOP, nosniff, no-referrer and cache headers; the API is unchanged. CI publishes `gymtracker-web.zip` next to the APK; `deploy/update-web.sh` installs it on the Pi (checks the zip, keeps the previous build, `--rollback`, `--file`, `--dry-run`); `install.sh` sets `GT_WEB_DIR`; `check.sh` shows the web build and headers. On the web the Account screen fills in the page's own address. Builder notes in `units/u7-web-hosting.md`. Tests: 41 server tests, `update-web.sh` run for real in CI. Checked in the browser against a local server; the Pi not checked. |
| D34 | **U7 rules (owner, 3 Dec 2026: "please implement U7", after the design session said the proposals would apply unless changed).** The Pi gets the web build from the GitHub release (`gymtracker-web.zip`, `deploy/update-web.sh`); the web version stays tailnet only, no Funnel; the web sign-in token is kept in browser storage (accepted risk for a personal, tailnet-only app). Details in `units/u7-web-hosting.md`. |
| D35 | **Rest timer tweaks (owner, 4 Dec 2026).** Confirmed from U2: warm-up sets get a shorter rest and the bundled beep stays, with two changes: the warm-up rest is 1 minute and editable (global setting, default 60 s), and the end sound is longer (about 3 seconds) because a short beep is missed while listening to music. Details in `units/u8-rest-tweaks.md`. |
| D36 | **Build record U8 Rest timer tweaks (owner: "a, please implement U8", 4 Dec 2026; built 4 Dec 2026 on `unit/u8-rest-tweaks`).** Warm-up rest is a synced setting `rest_warmup_s` (default 1:00, 0:15 to 5:00 in 15 s steps) edited in the rest sheet under "Warm-up sets"; the end sound is the U2 two-tone beep three times (about 2.8 s), generated by `app/scripts/make-rest-sound.js`, with a matching vibration; Android end channels renamed to `_v2` and the U2 channels deleted. Builder notes in `units/u8-rest-tweaks.md`. Tests: 111 app tests. Checked in the browser; the sound on a phone not checked. |
| D37 | **Cardio rules (owner, 4 Dec 2026).** Cardio gets its own group, equipment and nine built-in exercises as proposed in `units/u9-cardio.md`; a cardio set has time, distance, **speed** (the owner's addition) and level or incline; no rest timer after a cardio set (the owner rests while doing other exercises). The mock `mocks/v2/Cardio.html` is approved (owner "looks good", 4 Dec 2026). |
| D38 | **Build record U9 Cardio (owner: "please implement U9", 4 Dec 2026; built 4 Dec 2026 on `unit/u9-cardio`).** Cardio group and chip, cardio equipment, nine built-in cardio exercises, exercise kind `cardio` with sets of time, km, km/h and level or incline (the third of time, distance and speed calculated, never stored), no warm-up and no rest timer for cardio, cardio targets in the plan, History text per set, Progress with best distance, best speed with pace and longest time (Distance, Time, Speed charts). Store migration 7 (exercise table rebuilt for the new kind; `distance_m`, `speed_kmh`, `level` on `set` and `plan_set`). Builder notes in `units/u9-cardio.md`. Tests: 125 app tests. Checked in the browser; Android by the CI APK build. |

Next free ID: D39.

## 7. Open questions

| ID | Question | Recommendation |
|---|---|---|
| O1 | **Closed by D10.** Should phone and web share the same data (accounts and sync), or is each device separate for V1? | Device-only for V1, with an export and import; sync (for example Supabase with a login) as a later unit. The data model keeps IDs and timestamps so sync can be added. |
| O2 | **Closed by D14.** Stack. | Expo (React Native, TypeScript): native Android and a good web build from one codebase. Alternatives: Flutter (heavier web), a PWA (no Play Store, weaker background timers). |
| O3 | Repository. | **Closed by D8**: new private repo `GymTracker`. Reuse of MyFit, MyFit-Android or BFit180 not asked yet. |
| O4 | Units: kg only, or kg and lb? | kg with a setting for lb. |
| O5 | Are templates (routines such as "Push day") needed in V1? | Not in V1; "repeat a past workout" covers most of it. |
| O6 | **Closed by D11.** Backend and login for sync. | Supabase (Postgres, email or Google login, row-level security so each user sees only their data; free tier is enough). Alternative: Firebase. |
| O7 | Offline use in the gym (weak signal)? | Yes: the app works offline and syncs when back online. |
| O8 | Who uses the app: only you, or others later? | Only you for now; accounts still required for sync, no public sign-up flow in V1. |
| O9 | **Closed by D12.** Where does the server run? | The Raspberry Pi you already use for DMCockpit, reachable over Tailscale (private, no public URL), as in DMCockpit. Alternative: a small rented VPS if you want access without Tailscale on the phone. |
| O10 | **Closed by D13.** Server technology. | Node.js with TypeScript and SQLite: same language as the app, one process, simple backup. |
