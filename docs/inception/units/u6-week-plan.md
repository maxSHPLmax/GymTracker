# Unit U6: Week plan

**Status: proposed.** Not approved for build; waits for the owner's answers to the open questions and "please implement U6".

Decisions: D23 (week plan, mock approved; supersedes D7), D21 and D22 (U1 workout rules, which still apply), D10 (local first). Mock: `mocks/v2/WeekPlan.html` (screens A to D).

## Goal
The owner plans the week once, opens today's planned workout at the gym, adjusts it for today and starts it when ready. The timer runs only from Start.

## Reads first
`CLAUDE.md`; `lifecycle.md` decision log (D21 to D23); `units/u1-workout.md` (rules and builder notes); `app/src/store/` and `app/src/workout/`; the Expo docs for the installed SDK before touching an Expo API.

## Rules (Provisional, from the mock; confirmed by the answers below)
1. **The week repeats.** Each weekday (Monday to Sunday) is either a planned workout or a rest day. The plan applies every week until changed **[TBD: open question 1]**.
2. **A plan holds targets.** A planned day has a name and exercises in order; each exercise has sets with a set type (normal or warm-up), target kg and target reps. Kg follows D22: empty means body weight, negative is allowed.
3. **Today is a copy.** Opening today's plan creates today's workout from it, with the plan's exercises and sets copied in. Edits to that workout change today only. "Save changes to <weekday>'s plan" writes today's exercises and sets (types, kg, reps; not done marks) back to the plan for that weekday.
4. **Targets are real values.** Copied kg and reps are stored in the set rows, so ✓ marks them done as they are. Previous values from the last finished visit still show in the Last column, as in U1.
5. **Start runs the clock.** A workout opened from the plan is "not started": no running time, ✓ disabled, everything else editable. Start sets `started_at` to now; from then on it is the U1 workout screen. A not-started workout stays until it is started or discarded, also after midnight. It counts as the one unfinished workout (U1 rule), so Home shows it instead of a second one.
6. **No plan, no change.** On a rest day or a day without a plan, Home works as in U1 (Start workout, Repeat last).

## What to build
1. **Plan tab** (screen A): a new tab between Home and History. Seven rows Monday to Sunday with the workout name and "n exercises · n sets", or "Rest". Today's row is outlined. A line shows how many workouts are planned.
2. **Edit a planned day** (screen B): Workout / Rest day switch, editable name, exercises in order with set rows (set number or `W`, target kg, target reps, remove), "+ Add set", "+ Add exercise" (the U1 Add exercise screen), remove an exercise, reorder exercises. Every edit is saved at once. Switching to Rest day keeps the exercises until the day is switched back or cleared **[builder may choose; write it in Builder notes]**.
3. **Home on a planned day** (screen C): a "Today's plan" card (name, exercise names, counts) with "Open today's workout" as the primary button, and "Start an empty workout" as the secondary one in place of "Repeat last". The week strip also marks planned days (outlined grey dot); visited days stay filled.
4. **Today's workout, not started** (screen D): header "Not started · today only", ✓ disabled, a fixed footer with "Start workout", "Save changes to <weekday>'s plan" and "Discard". Discard asks first and soft-deletes the workout.
5. **Store:** new tables for the plan (for example `plan_day`, `plan_exercise`, `plan_set`), each with UUID, `created_at`, `updated_at` and `deleted_at` like the U0 tables, by the next migration number. The workout needs a way to be "not started" and to know which plan day it came from. `workout.started_at` is `NOT NULL` today, so the builder chooses the column change (a new column is easier in SQLite than relaxing `NOT NULL`) and notes it. New tables are added to the store's table list so sync (U5) can carry them.
6. **Tests:** store functions (edit plan, copy plan to today, save back to plan, start, discard, the one-unfinished rule, week strip data) on the SQLite test helper; component tests for the Plan tab, the day editor and the not-started workout; the Android and web checks from `CLAUDE.md`.

## Acceptance criteria
1. Plan Monday and Thursday with exercises and target sets; Tuesday stays Rest. After an app restart the plan is unchanged, and next week shows the same plan (if open question 1 is answered "repeating").
2. On Thursday, Home shows the Thursday plan. Opening it shows every planned exercise and set with the target kg and reps filled in, and no running time.
3. Change a set and add an exercise in today's workout: the plan does not change. Tap "Save changes to Thursday's plan": the plan now matches today's workout.
4. Start: running time starts at 0, ✓ works, and the finished visit appears on Home with duration measured from Start.
5. A target of -20 kg × 8 is copied, marked done with ✓ and counted as 0 in volume (D22).
6. Discard on a not-started workout removes it (soft delete) and Home offers the plan again.
7. On a day without a plan, Home and the workout behave exactly as in U1; the U1 tests still pass.
8. Typecheck, lint and tests pass in CI; the APK and the web build show the same flow.

## May touch
`app/src/` (new Plan tab route, plan screens, store functions, the Home and workout views, a new migration), `app/src/**/__tests__/`, `README.md`, the build record row (D24) in `lifecycle.md`. Never edit an existing migration.

## Left out
Plans per calendar week and "copy last week" (unless open question 1 says otherwise); several plans to choose from per day; a time estimate for a planned workout (the mock's "about 55 min", see open question 2); rest timer (U2); time-based exercises such as plank in seconds (U3); sync (U5); reminders or notifications for planned days.

## Reserved IDs
Build record: D24. Answers to the open questions: D25. Next free after this: D26.

## Open questions
1. **Repeating week or per calendar week?** Recommended: one week that repeats every week (set up once, smaller to build). Per calendar week fits changing weeks (for example a deload week) and could come later as "copy last week".
2. **Time estimate on the Today's plan card** ("about 55 min" in the mock): recommended to leave it out in U6, because there is no rule for it yet; it could later use the duration of the last visit from the same plan day.
3. **Order:** recommended to build U6 before U2 (rest timer), because it is what the owner needs at the gym now; U2 does not depend on it either way.
