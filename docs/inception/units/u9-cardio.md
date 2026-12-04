# Unit U9: Cardio

**Status: proposed (design session, 4 Dec 2026). Not approved for build. Build only after the owner says "please implement U9", the open questions are answered and this line is changed.**

Decisions: D22 (set types, body weight), D28 (timed exercises), D32 (library mock approved), D26 (rest time per exercise). The owner's request (4 Dec 2026): more exercises and equipment for cardio, for example running and a stair stepper. Mocks: the set row for cardio and the Cardio chip are new **[see open question 1]**; the library and the exercise form stay as in `mocks/v2/Library.html`. Depends on U3.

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
1. The cardio set row, the Cardio chip and a cardio exercise page: drawn as `mocks/v2/Cardio.html`; the owner approves ("Looks good") before "please implement U9". **[TBD, owner]**
2. The built-in cardio list: **Answered: OK (owner, 4 Dec 2026, D37).**
3. Fields of a cardio set: time, distance, level or incline, and speed (the owner asked for speed, 4 Dec 2026, D37). **Answered.**
4. No rest timer after a cardio set: **Answered: OK; the owner rests while doing other exercises (D37).**
