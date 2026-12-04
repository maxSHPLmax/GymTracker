# Unit U9: Cardio

**Status: approved for build (owner: "please implement U9", 4 Dec 2026). Built 4 Dec 2026 on `unit/u9-cardio` (D38).**

Decisions: D22 (set types, body weight), D28 (timed exercises), D32 (library mock approved), D26 (rest time per exercise). The owner's request (4 Dec 2026): more exercises and equipment for cardio, for example running and a stair stepper. Mock: `mocks/v2/Cardio.html` (library with the Cardio chip, cardio set row, exercise form, progress page; approved, D37). Depends on U3.

## Goal
Log cardio next to strength: choose a cardio exercise (running, stair stepper and so on), enter how long you did it and the numbers that matter for that machine, and see it in History and Progress.

## Reads first
`CLAUDE.md`; `lifecycle.md` D22, D26, D28, D32; `units/u3-library.md` and its Builder notes (types `weight_reps`, `reps`, `time`; equipment values; hide for built-ins); the set row and the History and Progress calculations in `app/src/`; Expo docs for any API used.

## What to build
1. **Muscle group "Cardio"** (chip in the Exercises tab and in the picker) and **equipment values** for it: treadmill, stair stepper, exercise bike, rowing machine, elliptical, outdoors, other.
2. **Built-in cardio exercises** (fixed ids, added by a migration, synced like the other built-ins): Running (treadmill), Running (outdoors), Walking (incline treadmill), Stair stepper, Exercise bike, Rowing machine, Elliptical, Jump rope, Swimming. Names and the list are the owner's to change **[see open question 2]**.
3. **New exercise type `cardio`:** a set (one interval or the whole session) has a **duration** (mm:ss or h:mm:ss, required) and optional **distance (km)**, optional **speed (km/h)**, optional **level or incline** (a plain number, label depends on the equipment: "Level" for stepper, bike and elliptical; "Incline %" for treadmill) **[see open question 3]**. Stored in the existing `duration_s` column plus new nullable columns `distance_m`, `speed_kmh` and `level` on `set`. When two of time, distance and speed are entered, the third is shown as a read-only value (speed = distance / time, distance = speed × time), and the stored values are only the ones typed (new migration, synced like the other columns).
4. **Set row for cardio:** columns Time, Distance, Speed and Level (the Level column only for equipment that has one) instead of kg and reps; "+ Add set" adds another interval; warm-up is not used. No rest timer after a cardio set (U2 stays for strength) **[see open question 4]**.
5. **Exercise form:** the type switch gets a fourth choice "Cardio" next to Weight × reps, Reps only and Time; picking it shows the equipment list for cardio.
6. **History and Progress:** a visit shows cardio sets as "30:00 · 5.2 km · level 8"; the visit's volume ignores cardio. The exercise page for a cardio exercise shows best distance, longest time and best speed (from the typed speed, or distance / time; pace in min per km is shown beside it) and a chart with a view switch (Distance, Time, Speed), same range switch as the others.
7. **Plan (U6):** cardio exercises can be planned with target time, distance, speed and level.
8. **Tests:** calculations (pace, best distance, ignoring cardio in volume and 1RM), store functions, migration on the previous version, set row and form screens, sync of the new columns; Android and web checked.

## Acceptance criteria
1. "Cardio" appears as a group and the nine built-in cardio exercises are in the library and the picker.
2. Log Running 30:00, 5.2 km: the set shows saved values after a restart; History shows "30:00 · 5.2 km"; Progress shows best distance 5.2 km and speed 10.4 km/h (pace 5:46 per km).
3. Log Stair stepper 15:00, level 8 without distance: no pace is shown and nothing breaks.
4. Cardio never changes strength volume, 1RM or "New best" results.
5. The new columns sync to the other device without changing the sync engine.
6. Typecheck, lint and tests pass in CI; APK and web build show the same flow.

## May touch
`app/src/` (library, picker, set row, exercise form, History, Progress, plan, store), one new migration, `app/src/**/__tests__/`, `server/` only if the settings or column allow list needs the new columns, `README.md`, the build record row in `lifecycle.md`.

## Left out
GPS tracking, heart rate, calories, pace targets with alerts, interval timers (work and rest cycles), import from watches or Strava, units in miles (D6 stays kg and km).

## Reserved IDs
Build record: D38. Answers to the open questions: D37. Next free after this: D39.

## Open questions
1. The cardio set row, the Cardio chip and a cardio exercise page: drawn as `mocks/v2/Cardio.html` and approved (owner "looks good", 4 Dec 2026, D37).
2. The built-in cardio list: **Answered: OK (owner, 4 Dec 2026, D37).**
3. Fields of a cardio set: time, distance, level or incline, and speed (the owner asked for speed, 4 Dec 2026, D37). **Answered.**
4. No rest timer after a cardio set: **Answered: OK; the owner rests while doing other exercises (D37).**

## Builder notes (4 Dec 2026)
- Code: `app/src/cardio/cardio.ts` (equipment, level or incline, calculation, pace, parsing, text) and `cardio-fields.tsx` (the set fields, shared by the workout and the plan). Exercise kind `cardio`, group `Cardio`, equipment values `treadmill`, `stair_stepper`, `exercise_bike`, `rowing_machine`, `elliptical`, `outdoors`, `other`.
- Store migration 7: SQLite cannot change the `kind` CHECK in place, so the `exercise` table is rebuilt with the same columns and rows (foreign keys off around that one migration, as SQLite prescribes, and checked before the commit). `set` and `plan_set` get `distance_m` (metres), `speed_kmh` and `level`. Checked in the browser on a database that was at version 6.
- Built-in names follow the approved mock: "Walking (incline)" (the brief said "Walking (incline treadmill)"). Like Plank, each is added only if no exercise with that name exists, with the seed rows' fixed time so sync does not resend them.
- Columns: Time, Km, Km/h on every cardio row, plus Level (stair stepper, exercise bike, elliptical) or Incline % (treadmill). The mock's stair stepper row had no Km column; the brief lists distance for all, so Km is shown for all.
- Typing: time as `30:00`, `1:05:00` or plain minutes (`30` is 30:00; for the U3 "Time" kind a plain number is still seconds); km and km/h with a dot or comma; incline may be negative.
- With two of time, distance and speed typed, the third shows in a dashed read-only cell and is not stored; with all three typed, all show as typed.
- No warm-up on cardio rows (tapping the set number does nothing; long press still removes). No rest timer: ticking a cardio set starts none and leaves a running rest alone; the card shows "no rest timer" instead of the rest chip; the library leaves out the rest time for cardio.
- Progress for cardio: per session the distances and times add up (intervals) and the best speed is the highest of the sets (typed, or distance / time); pace comes from that speed. Tiles: best distance, best km/h, longest; chart views Distance, Time, Speed; the Progress list shows best km, or longest time without distance.
- History shows each cardio set as typed: "30:00 · 5.2 km · incline 1%". Volume, 1RM and New best ignore cardio (no kg).
- Fix on the way: Finish removed a not-done set that had only a time (Plank too); a set with any typed value is now kept.
- An app or web build older than this one cannot store a cardio exercise from sync (its CHECK refuses the kind): update the phone and run `update-web.sh` on the Pi.
- Checked in the browser: Cardio chip and nine exercises, picker, cardio rows with 10.4 km/h calculated from 30:00 and 5.2 km, no rest bar after the tick, Finish, Progress page (5.2 km, 10.4, 30:00, pace 5:46), the form with the Cardio type and cardio equipment. Not checked: Android on a device; two devices syncing cardio (covered by a test).
