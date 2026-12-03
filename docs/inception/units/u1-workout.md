# Unit U1: Workout

**Status: approved for build (owner: "please implement U1", 3 Dec 2026).**

Decisions: D1, D10 (local first, sync later), D14 (Expo), D15 (mocks approved as direction); D6 and D7 are provisional and apply as stated below. Mocks: `mocks/v1/Main.dc.html` (Home), `mocks/v1/Workout.dc.html` (Active workout). The rest bar in the Workout mock belongs to U2 and is not built here.

## Goal
The core loop works on the device: start a visit, add exercises, log sets, finish. Everything is stored in the local store from U0; nothing talks to the server (U5).

## Reads first
`CLAUDE.md`; `lifecycle.md` sections 3 and 4 and the decision log; `app/src/store/` (schema, migrations, driver) and the Expo docs for the installed SDK before touching an Expo API.

## What to build
1. **Home tab** per the Home mock, reduced to what U1 can supply: a "Start workout" button, "Repeat last" (D7: copies the exercises of the newest finished visit, with empty sets and the old values as hints), and the list of recent visits (name, date, exercises, duration, sets, volume). The week strip and goal are drawn from the same data; the weekly goal is fixed at 3 until a setting exists **[see open question 3]**.
2. **Start and resume.** One unfinished workout at a time. Starting creates a `workout` row and opens the Active workout screen with a running timer computed from `started_at`, so it survives an app restart and a closed tab. On start the app shows the unfinished workout instead of creating a second one.
3. **Active workout screen** per the mock: title (default "Workout", editable), running time, Finish. For each exercise: its sets as rows (set number or `W` for warm-up, previous values, kg, reps, done check), "+ Add set", and "+ Add exercise". Marking a set done saves it at once; every edit is written immediately (no save button).
4. **Previous values hint:** for each set position, the values from the last finished visit that contained the same exercise.
5. **Add exercise (minimal):** a search box over the exercises in the store plus "create new" (name only). U1 seeds a short built-in list so the screen is usable; the full library screen, groups and equipment are U3 **[see open question 1]**.
6. **Finish:** sets `ended_at`; sets that are not done and have no values are removed; an empty workout can be discarded (soft delete). Then Home shows the visit under recent visits.
7. **Edit and delete:** change or remove a set, remove an exercise from the visit, delete a visit (soft delete: `deleted_at`, never a hard delete).
8. **Negative weights (owner, 3 Dec 2026):** the kg field accepts a minus sign for counterweight machines (assisted pull-up, assisted dip). Stored as a negative `weight_kg`; shown with the minus; no lower limit check except that it is a number. Volume treats a negative weight as 0 **[see open question 5]**.
9. **Units:** kg only in U1 (D6 provisional); weights are stored in kg, so a later lb setting is display only.
10. **Tests:** store functions for every operation above (start, resume, add set, previous values, finish, repeat last, soft delete) on the SQLite test helper; component tests for the Active workout screen; the Android and web checks from `CLAUDE.md`.

## Acceptance criteria
1. Start a workout, add two exercises and several sets, mark sets done, finish: the visit is listed on Home with correct duration, set count and volume (sum of kg × reps of done sets).
2. Closing and reopening the app (and reloading the browser tab) during a workout keeps all entries and the running time.
3. "Repeat last" creates a visit with the same exercises in the same order, empty sets, previous values shown.
4. Previous-value hints come from the last finished visit with that exercise and ignore deleted rows and the current visit.
5. A set of -20 kg × 8 can be entered, saved, shown with its minus after a restart, and does not reduce the visit's volume.
6. Every row written has a UUID, `created_at`, `updated_at`; deleting sets `deleted_at` and the row disappears from every screen.
7. Typecheck, lint and tests pass in CI; the APK and the web build show the same flow.

## May touch
`app/src/` (tabs Home and the new Active workout route, store functions, a new migration only if the schema needs it), `app/src/**/__tests__/`, `README.md`, the build record row in `lifecycle.md`. Never edit an existing migration; add the next number.

## Left out
Rest timer, sound, vibration, notification (U2); the full exercise library and own-exercise management (U3); history calendar, visit details and progress charts (U4); sync (U5); templates (D7); lb setting (D6); body weight; set types beyond normal and warm-up; supersets.

## Reserved IDs
Build record: D21. Next free after this: D23. Answers to the open questions: D22.

## Open questions
1. Exercise source: because U3 comes later, may U1 seed about 30 common exercises (name, muscle group, `is_custom = 0`)? Proposed: yes, as a migration, so U3 only adds the screen. **Answered: as proposed (owner, 3 Dec 2026, D22).**
2. Body-weight exercises (Pull-up shows "BW" in the mock): proposed rule is weight empty means body weight, shown as "BW", and volume counts it as 0. **Answered: as proposed (owner, 3 Dec 2026, D22).**
3. Weekly goal "3" on Home: proposed fixed value in U1, a setting in a later unit. **Answered: as proposed (owner, 3 Dec 2026, D22).**
4. Warm-up sets (`W` in the mock): the schema has no set type. Proposed: add a `set_type` column ('warm_up' or 'normal') by migration 2; warm-ups are excluded from volume. **Answered: as proposed (owner, 3 Dec 2026, D22).**
5. Volume with negative weights (assisted exercises): proposed that they count as 0 in volume and that progress (U4) later uses the least assistance as the best set. **Answered: as proposed (owner, 3 Dec 2026, D22).**

## Builder notes (3 Dec 2026)
Choices made where the brief left room; each is easy to change in a later brief.
- **Set count** on Home and in the week summary counts done working sets; warm-ups are not counted (same rule as volume, D22).
- **Finish** also removes an exercise that has no sets left after the empty sets are removed.
- **Add exercise** creates as many empty sets, of the same types, as the exercise had in its last finished visit; a new exercise gets one set.
- **Gestures:** tap the set number to switch between warm-up (`W`) and working set; long press the set number to remove a set; the `⋯` button removes an exercise; long press a visit on Home to delete it. All ask before deleting.
- **Seeded exercises** have fixed UUIDs (migration 3), so every device gets the same rows and sync (U5) will not duplicate them. All use kind `weight_reps`; time-based exercises (plank) are left for U3.
- **Workout name** is a new nullable column (migration 2, with `set_type`); an empty name shows as "Workout".
