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
| U2 Rest timer | Rest timer with sound, vibration, notification (mock 2) | U1 |
| U3 Library | Exercise library and own exercises (mock 3) | U0 |
| U4 History and progress | History list, visit details, progress per exercise (mock 4, 5) | U1 |
| U5 Sync | Push and pull between app and server, conflict rule, offline queue | U0, U1 |

## 6. Decision log

| ID | Decision |
|---|---|
| D1 | The product is a gym tracker for gym visits and exercises with timers, as an Android app plus a web version (owner, 2 Dec 2026). |
| D2 | The project follows the DMCockpit process: decisions with IDs in this log, every screen as a mock first, a build only after "please implement" for a unit with an approved brief, small units with tests and a short report, handovers (owner, 2 Dec 2026). |
| D3 | The first prototype started before D2 is stopped and not used; building starts from U0 after approval (design session, 2 Dec 2026). |

| D4 | **Superseded by D14.** Was: provisional Expo stack. |
| D5 | **Superseded by D10.** Was: device-only V1. |
| D6 | **Provisional (O4).** Weights in kg with a setting for lb. Not confirmed (design session, 2 Dec 2026). |
| D7 | **Superseded by D23.** **Provisional (O5).** No templates in V1; "repeat last workout" instead. Not confirmed (design session, 2 Dec 2026). |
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
| D20 | **Pi deployment of the sync server (owner ran the install, 3 Dec 2026).** `GT_PORT` is 9999 on the Pi (closes U0 open question 2; 8765 belongs to the owner's Mimika backup server and must stay untouched). Published on the tailnet only at HTTPS port 8446 (`tailscale serve --https=8446`); the account exists, the database is at schema 1 and the daily backup timer is on. One mishap: the first `tailscale serve` command pointed :8443 at the Mimika port and replaced its public (Funnel) entry; the owner restored it the same day with `tailscale funnel --https=8443`. Rule for later: before any `tailscale serve` or `funnel` command, run `tailscale serve status` and use a port that is not listed. |
| D21 | **Build record U1 Workout (owner: "please implement U1", 3 Dec 2026; built 3 Dec 2026 on `unit/u1-workout`).** Home tab (start or resume, repeat last, this week with goal 3, recent visits with duration, sets and volume; long press deletes a visit), Active workout route (editable name, running time from `started_at`, sets with previous values, kg with minus for counterweights, reps, done, warm-up, add and remove), minimal Add exercise (search and create by name). Store migrations 2 (`set_type`, workout `name`) and 3 (30 built-in exercises with fixed UUIDs). Rules as D22; builder choices listed under "Builder notes" in `units/u1-workout.md`. Tests: 34 app tests (store and screen). Checked in the browser; Android by the CI APK build. |
| D22 | **U1 rules (owner, 3 Dec 2026, "ok" to the proposals).** Seed about 30 common exercises by migration; empty weight means body weight ("BW", counts 0 in volume); negative weight allowed for counterweight machines (counts 0 in volume, least assistance is the best set); weekly goal fixed at 3; warm-up set type via migration 2, excluded from volume. Details in `units/u1-workout.md`. |
| D23 | **Week plan replaces "no templates" (owner, 3 Dec 2026).** The owner wants to compose a workout before starting it, planned for a whole week, with today's workout editable after it is taken from the plan. This supersedes D7 (no templates in V1). Mock `mocks/v2/WeekPlan.html` approved (owner: "PC mock looks good", 3 Dec 2026): Plan tab, edit a planned day, Home on a planned day, today's workout before Start. The six rules shown in the mock are **Provisional** until the owner answers the U6 brief's open questions; whether the plan repeats every week or is planned per calendar week is **[TBD]** (U6 open question 1). |

Next free ID: D26 (D24 and D25 are reserved for U6).

## 7. Open questions

| ID | Question | Recommendation |
|---|---|---|
| O1 | **Closed by D10.** Should phone and web share the same data (accounts and sync), or is each device separate for V1? | Device-only for V1, with an export and import; sync (for example Supabase with a login) as a later unit. The data model keeps IDs and timestamps so sync can be added. |
| O2 | **Closed by D14.** Stack. | Expo (React Native, TypeScript): native Android and a good web build from one codebase. Alternatives: Flutter (heavier web), a PWA (no Play Store, weaker background timers). |
| O3 | Repository. | **Closed by D8**: new private repo `GymTracker`. Reuse of MyFit, MyFit-Android or BFit180 not asked yet. |
| O4 | Units: kg only, or kg and lb? | kg with a setting for lb. |
| O5 | **Closed by D23 (week plan).** Are templates (routines such as "Push day") needed in V1? | Not in V1; "repeat a past workout" covers most of it. |
| O6 | **Closed by D11.** Backend and login for sync. | Supabase (Postgres, email or Google login, row-level security so each user sees only their data; free tier is enough). Alternative: Firebase. |
| O7 | Offline use in the gym (weak signal)? | Yes: the app works offline and syncs when back online. |
| O8 | Who uses the app: only you, or others later? | Only you for now; accounts still required for sync, no public sign-up flow in V1. |
| O9 | **Closed by D12.** Where does the server run? | The Raspberry Pi you already use for DMCockpit, reachable over Tailscale (private, no public URL), as in DMCockpit. Alternative: a small rented VPS if you want access without Tailscale on the phone. |
| O10 | **Closed by D13.** Server technology. | Node.js with TypeScript and SQLite: same language as the app, one process, simple backup. |
