# Inception: Gym tracker

Status: **draft 0.1, 2 December 2026**. Nothing here is built. Everything marked *proposed* needs the owner's decision.

## 1. Purpose

One personal tool to track gym visits: what was trained, sets with weight and reps, and timers for the workout and the rest between sets. It runs as an Android app and as a web version.

## 2. Users and platforms

| Topic | State |
|---|---|
| Users | The owner. More users only if sync with accounts is chosen (O1). |
| Platforms | Android app and web version (owner, D1). iOS not planned, kept possible. |
| Stack | *Proposed* (O2): Expo (React Native, TypeScript), one codebase for Android and web. |
| Data | *Proposed* (O1): on the device first, works offline. Sync between phone and web **[TBD]**. |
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
| U0 Foundation | Project skeleton for Android and web, local store, navigation, theme, tests | O2, O3 |
| U1 Workout | Start, log exercises and sets, finish (mock 1, 2) | U0 |
| U2 Rest timer | Rest timer with sound, vibration, notification (mock 2) | U1 |
| U3 Library | Exercise library and own exercises (mock 3) | U0 |
| U4 History and progress | History list, visit details, progress per exercise (mock 4, 5) | U1 |

## 6. Decision log

| ID | Decision |
|---|---|
| D1 | The product is a gym tracker for gym visits and exercises with timers, as an Android app plus a web version (owner, 2 Dec 2026). |
| D2 | The project follows the DMCockpit process: decisions with IDs in this log, every screen as a mock first, a build only after "please implement" for a unit with an approved brief, small units with tests and a short report, handovers (owner, 2 Dec 2026). |
| D3 | The first prototype started before D2 is stopped and not used; building starts from U0 after approval (design session, 2 Dec 2026). |

| D4 | **Provisional (O2).** Stack: Expo (React Native, TypeScript), one codebase for Android and web. Not confirmed by the owner (design session, 2 Dec 2026). |
| D5 | **Provisional (O1).** V1 stores data on the device only, works offline; export and import instead of sync; the data model keeps IDs and timestamps so sync can be added later. Not confirmed (design session, 2 Dec 2026). |
| D6 | **Provisional (O4).** Weights in kg with a setting for lb. Not confirmed (design session, 2 Dec 2026). |
| D7 | **Provisional (O5).** No templates in V1; "repeat last workout" instead. Not confirmed (design session, 2 Dec 2026). |
| D8 | Repository: private GitHub repo `GymTracker` on the owner's account (O3 resolved as a new repository); local folder `D:\Projects\GymTracker` beside `D:\Projects\dmcp` (design session on the owner's instruction, 2 Dec 2026). |
| D9 | Five draft mocks (Home, Active workout with rest timer, Add exercise, History, Exercise progress) are drawn and wait for the owner's review; none is approved yet (design session, 2 Dec 2026). |

Next free ID: D10.

## 7. Open questions

| ID | Question | Recommendation |
|---|---|---|
| O1 | Should phone and web share the same data (accounts and sync), or is each device separate for V1? | Device-only for V1, with an export and import; sync (for example Supabase with a login) as a later unit. The data model keeps IDs and timestamps so sync can be added. |
| O2 | Stack. | Expo (React Native, TypeScript): native Android and a good web build from one codebase. Alternatives: Flutter (heavier web), a PWA (no Play Store, weaker background timers). |
| O3 | Repository. | **Closed by D8**: new private repo `GymTracker`. Reuse of MyFit, MyFit-Android or BFit180 not asked yet. |
| O4 | Units: kg only, or kg and lb? | kg with a setting for lb. |
| O5 | Are templates (routines such as "Push day") needed in V1? | Not in V1; "repeat a past workout" covers most of it. |
