# Unit U3: Exercise library

**Status: approved for build (owner: "please implement U3", 3 Dec 2026); built 3 Dec 2026 on `unit/u3-library`, build record D31. Open questions 2 and 3 were built as proposed.**

Decisions: D15 (mocks approved as direction), D22 (set types, body weight, negative weights), D26 (rest time per exercise), D28 (timed exercises show best time). Mocks: `mocks/v1/Library.dc.html` (Add exercise: search, group chips, Recent, All A to Z, multi-select "Add 2 exercises"); `mocks/v2/Library.html` (Exercises tab and exercise form; approved, D32). Depends on U1.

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
1. The Exercises tab and the form: drawn and approved as `mocks/v2/Library.html` (owner "looks good", 3 Dec 2026, D32).
2. Hiding built-in exercises: proposed as written (hide, not delete) so history stays whole. **[TBD, owner]**
3. Equipment values: proposed barbell, dumbbell, machine, cable, body weight, other. **[TBD, owner]**

## Builder notes
- Code: `app/src/library/` (`library.ts` store functions and rules, `library-view.tsx` Exercises tab, `exercise-view.tsx` exercise page and form, `picker-view.tsx` Add exercise picker, `parts.tsx` group chips). Routes: `/exercises` (tab), `/exercise` (page, or a new exercise without `id`), `/add-exercise` (picker). The U1 picker `add-exercise-view.tsx` is removed.
- Migration 6: `exercise.hidden_at` (hide), `plan_set.duration_s` (target time for timed exercises in the plan; the planned workout, Add to plan and Save to plan copy it). The built-in exercises get their equipment; Push-up becomes reps only (acceptance 6); Plank (Core, body weight, time) is added as a built-in, unless an exercise named Plank already exists. Every device makes this change itself with the same fixed `updated_at` (one second after the seed rows, or the row's own later edit), so a row from the server does not undo it. The sync code is unchanged; the new columns travel because the engine reads the table columns.
- Equipment is stored as `barbell`, `dumbbell`, `machine`, `cable`, `body_weight`, `other` and shown as words. Muscle group and equipment can be left empty ("None").
- A name is unique among exercises that are not removed, hidden ones included, case and extra spaces ignored. Acceptance 1 says "Face pull", but Face pull is a built-in exercise, so the test uses "Band face pull"; creating "Face pull" asks for another name.
- Removing an own exercise also removes it from the week plan (a plan is for the future); old visits keep it, with its name.
- Hiding is only for built-in exercises; own ones are removed. Hidden exercises are dimmed in the Exercises tab and can be shown again from their page.
- Picker: "Recent" is the 5 newest exercises of past visits (not the visit being edited) and shows only without a search or group filter. "+ New" opens the form; after Save the new exercise is ticked in the picker. Group options in the form open below the field instead of a system drop-down, the same on Android and web.
- Duration field: "1:15" or plain seconds ("75"); a dot works as the colon. A new exercise starts with rest 1:30, changed on its page after Save.
- Not verified on a device: the screens on Android (CI builds the APK). Checked in the browser (web): create, duplicate name, picker with three exercises in the picked order, "+ New" from the picker, Plank 1:15 as best time in Progress, built-in exercise page.
