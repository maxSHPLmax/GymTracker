# Unit U6: Week plan

**Status: approved for build (owner: "please implement U6", 3 Dec 2026).** The open questions were not answered separately; the builder took the recommended answers (see Open questions) and told the owner before building.

Decisions: D22 (weights: empty is body weight, negative allowed), D23 (week plan). Mock: `mocks/v2/Plan.html` (screens A to D; the rules at its top are part of this brief). Depends on U1. U2 (rest timer) may be built first or after; they do not touch the same files except the workout screen.

## Goal
Plan the week once, then open a day's planned workout and press Start when ready. The visit's clock runs from Start.

## Reads first
`CLAUDE.md`; `lifecycle.md` D22, D23; `units/u1-workout.md` (Builder notes); `app/src/store/` and the U1 workout screen; Expo docs for the installed SDK.

## What to build
1. **Plan storage (new migration, never edit an old one):** `plan_day` (weekday 1 to 7, name, rest flag), `plan_exercise` (plan day, exercise, position), `plan_set` (plan exercise, position, target kg, target reps, set type). All with UUID, `created_at`, `updated_at`, `deleted_at` like every synced table. One live plan day per weekday.
2. **Plan tab** (screen A): a fifth tab; seven weekdays, each a workout (name, exercises and sets count) or Rest; today outlined; tap opens screen B.
3. **Edit a planned day** (screen B): Workout or Rest switch, name, exercises in order (reorder), sets with target kg and reps, warm-up by tapping the set number, add and remove sets and exercises, "+ Add exercise" with the U1 picker. Saves as you type. Kg empty is body weight, negative is allowed (D22).
4. **Home on a planned day** (screen C): "Today's plan" card and "Open today's workout"; "Start an empty workout" stays. The week strip marks planned days. On an unplanned day Home works as in U1.
5. **Today's workout before Start** (screen D): opening creates a workout that has not started (a new nullable `started_at` state or flag; the builder proposes the field in the build notes) with the planned exercises and sets copied in, targets as real kg and reps values, last time's values shown, ✓ disabled. Edits change this workout only. "Save changes to Thursday's plan" writes the edits back to that weekday. "Discard" deletes it (soft delete). **Start** sets `started_at` and continues as the U1 workout. The copy survives midnight until started or discarded.
6. Tests for the store (create plan, copy to workout, save back to plan, discard, start sets the clock, rest day, unplanned day) and for the screens; Android and web checked.

## Acceptance criteria
1. Plan Mon to Sun with two workouts and rest days; restart the app; the plan is still there.
2. On a planned day Home shows the plan; opening the workout does not start the timer; Start does, and the duration counts from Start.
3. Changing a set in today's workout does not change the plan unless "Save changes to Thursday's plan" is tapped.
4. The finished visit does not change when the plan is edited later.
5. A planned set of -20 kg × 8 and an empty-kg set work as in U1; warm-up sets are excluded from volume.
6. Typecheck, lint and tests pass in CI; APK and web build show the same flow.

## May touch
`app/src/` (new tab and routes, store functions, one new migration), tests, `README.md`, the build record row in `lifecycle.md`.

## Left out
Named reusable templates (D7), a separate plan per calendar week, notifications or reminders for planned days, sync (U5), rest timer (U2), sharing plans.

## Reserved IDs
Build record: D24. Next free after this: D25.

## Open questions
1. One repeating week (provisional in D23) or a plan per calendar week. **Built as one repeating week** (the recommendation; the owner said "please implement U6" without answering, 3 Dec 2026). Still open for the owner to confirm.
2. Time estimate on the "Today's plan" card ("about 55 min" in the mock): recommended to leave it out of U6, because there is no rule for it yet; later it could use the duration of the last visit from the same weekday. **Built without the estimate** (recommendation).
3. Order: recommended to build U6 before U2 (rest timer), because it is what the owner needs at the gym now. **Answered by "please implement U6"** (3 Dec 2026).

## Builder notes (3 Dec 2026)
Choices made where the brief left room; each is easy to change in a later brief.
- **Storage:** migration 4 adds `plan_day`, `plan_exercise`, `plan_set` and two workout columns: `status` ('ready' or 'started', default 'started') and `plan_day_id`. A ready workout keeps a placeholder `started_at` (when it was opened); Start overwrites it with the start time. Old workouts are 'started', so nothing changes for them.
- **A weekday with no row is a rest day.** Switching a day to Workout creates its row; switching to Rest keeps its exercises, so switching back restores them.
- **Adding an exercise to the plan** copies the sets of the last finished visit with that exercise (types, kg, reps) as targets; a new exercise gets one empty set. "+ Add set" copies the kg and reps of the exercise's last set.
- **Reorder** uses up and down arrows on each exercise instead of dragging (the mock's ⋮⋮), because they work the same on Android and web. "⋯" removes an exercise; "×" removes a set; tapping the set number switches warm-up.
- **Finish of a workout from the plan** removes every set that is not done, because its values are targets, not logged values. Discard on a ready workout soft-deletes it; the plan stays as it is.
- **Home after today's plan is done:** once a workout from today's plan is finished today, Home goes back to "Start workout" and "Repeat last" instead of offering the plan again.
- **Home with a ready workout** shows "Open <name> · not started" instead of the Resume button with the clock.
- **"Save changes to <weekday>'s plan"** is shown only before Start and asks first; it replaces that weekday's exercises and sets with today's (types, kg, reps, name).
- **Add exercise** is one screen for both a workout and a plan day (`/add-exercise?workoutId=` or `?weekday=`).
