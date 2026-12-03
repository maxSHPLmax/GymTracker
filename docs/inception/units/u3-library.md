# Unit U3: Exercise library

**Status: proposed (design session, 3 Dec 2026). Not approved for build. Build only after the owner says "please implement U3", the open questions are answered and this line is changed.**

Decisions: D15 (mocks approved as direction), D22 (set types, body weight, negative weights), D26 (rest time per exercise), D28 (timed exercises show best time). Mocks: `mocks/v1/Library.dc.html` (Add exercise: search, group chips, Recent, All A to Z, multi-select "Add 2 exercises"); the Exercises tab and the exercise form are new **[see open question 1]**. Depends on U1.

## Goal
Manage the exercises: browse and search the library, create your own, edit and remove them, and pick several at once when building a workout or a plan. Timed exercises (plank) can be logged.

## Reads first
`CLAUDE.md`; `lifecycle.md` decisions D15, D22, D26, D28; `units/u1-workout.md` and `units/u2-rest-timer.md` Builder notes; `app/src/app/add-exercise.tsx`, the Exercises tab, the store (`exercise` table: name, muscle group, equipment, kind `weight_reps` / `reps` / `time`, `is_custom`, `rest_s`); Expo docs for any API used.

## What to build
1. **Exercises tab:** search box, muscle group chips (All, Chest, Back, Legs, Shoulders, Arms, Core, Mine), the list A to Z with name, group and equipment; tap opens the exercise page. "New" button.
2. **Exercise page and form:** name, muscle group, equipment (barbell, dumbbell, machine, cable, body weight, other), type (weight and reps, reps only, time), rest time (the chip of U2), and last result. Own exercises (`is_custom`) can be edited and removed (soft delete). Built-in exercises can be edited only in rest time and can be hidden instead of deleted, which also keeps old visits intact. Names are unique among live exercises (case ignored); a duplicate asks for another name.
3. **Add exercise picker** per the mock, replacing the minimal U1 screen: search, group chips, "Recent" (exercises used in the last visits, newest first), "All · A to Z", checkboxes, "+ New" at the top, and the button "Add n exercises" that adds all chosen ones in the order picked. Works for a workout (U1) and for a planned day (U6).
4. **Timed exercises:** for type `time` the set row shows a duration field (mm:ss) instead of reps; a stopwatch shortcut is not needed. Duration is stored in the existing `duration_s` column. History and Progress (U4) show best time as decided in D28; volume and 1RM exclude them.
5. **Reps-only exercises** (type `reps`): kg field hidden, reps only.
6. **Tests:** store functions (create, edit, duplicate name, hide, soft delete, recent list), picker logic (multi-select order), the duration field and its U4 best-time display, screens; Android and web checked.

## Acceptance criteria
1. Create "Face pull" (shoulders, cable, weight and reps); it appears in the library, in the picker under "Mine", and can be used in a workout and in the plan.
2. Editing an own exercise's name changes it in old visits and charts; deleting it keeps old visits readable.
3. A built-in exercise cannot be deleted, can be hidden, and a hidden one disappears from the picker but not from history.
4. Picking three exercises in the picker adds them in the picked order in one step.
5. A plank set takes 1:15, saves as 75 s and shows as best time in Progress.
6. A reps-only exercise (Push-up) shows no kg field.
7. Typecheck, lint and tests pass in CI; APK and web build show the same flow; the new rows sync (U5) without changes to the sync code.

## May touch
`app/src/` (Exercises tab, exercise route, picker, set row for duration and reps-only, store functions, one migration only if a column is needed, for example `hidden_at`), `app/src/**/__tests__/`, `README.md`, the build record row in `lifecycle.md`. Sync rules are untouched; a new column must be in the synced table definition (builder checks `server` accepts it, rows are stored as JSON).

## Left out
Exercise images or videos, exercise instructions, merging duplicates, import from a list, sharing exercises, supersets, sync code changes (U5).

## Reserved IDs
Build record: D31. Answers to the open questions: D32. Next free after this: D33.

## Open questions
1. The Exercises tab, exercise page and form have no mock. Proposed: the design session draws them and the owner approves ("Looks good") before "please implement U3". **[TBD, owner]**
2. Hiding built-in exercises: proposed as written (hide, not delete) so history stays whole. **[TBD, owner]**
3. Equipment values: proposed barbell, dumbbell, machine, cable, body weight, other. **[TBD, owner]**
