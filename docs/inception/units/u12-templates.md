# Unit U12: Workout templates

**Status: proposed (waiting for the owner's "please implement U12").**

Decisions: D7 (replaced), D23 and D24 (week plan, the shape a template copies), D37 (cardio targets), D41 (template rules). Mock: `mocks/v2/HomeTemplates.html` screens 1 ("Start from template" on Home), 5 (Plan tab with Week and Templates, the start list) and 6 (template editor, Save as template). Depends on U6.

## Goal
Keep named workouts such as "Push day" and start them, put them on a weekday or make one from a past visit.

## Reads first
`CLAUDE.md`; `lifecycle.md` D23, D24, D37, D41; `units/u6-week-plan.md` and its Builder notes; `app/src/plan/` (plan model, `plan-view.tsx`, `plan-day-view.tsx`, `openTodaysWorkout`); `app/src/history/visit-view.tsx`; `app/src/workout/home-view.tsx`; `app/src/sync/engine.ts`.

## What to build
1. **Store:** a template has a name and ordered exercises with target sets, the same fields as a plan day (cardio targets included). New tables `template`, `template_exercise`, `template_set` mirroring the plan tables (new migration, synced). If reusing the plan tables with a template key is clearly simpler, the builder may do that and records why in the Builder notes.
2. **Plan tab:** a Week | Templates switch at the top (mock screen 5). Templates lists each template with its exercises, "n exercises · n sets", and a pill with the weekdays whose plan day was last filled from it (or "not in plan"). "+ New" creates "New template" and opens the editor.
3. **Template editor** (mock screen 6): rename, add, reorder, remove exercises and edit target sets, written at once as in the plan day editor (reuse it). The ⋯ menu has Rename and Delete (with a confirm). Buttons "Start this workout" and "Put on a weekday".
4. **Start:** "Start this workout" and Home's "Start from template" (a list sheet, mock screen 5 bottom) create a workout with the template's exercises and target sets, as today's planned workout does, and open it. Home shows "Start from template" only when a template exists.
5. **Put on a weekday:** pick Mon to Sun; the template is copied into that plan day, replacing its exercises (confirm when the day has exercises). The day keeps the template's name. No link is kept: later edits to the template do not change the day. The pill in the list comes from a nullable `source_template_id` on `plan_day` (only for the pill).
6. **Save as template:** the ⋯ menu of a past visit gets "Save as template". It asks for a name (default the visit's name) and creates a template with the visit's exercises and, per exercise, its done non-warm-up sets as target sets.
7. **Tests:** migration, create, edit, delete, start from template, put on a weekday (replace and no link), save from a visit (warm-ups left out), sync of the new tables.

## Acceptance criteria
1. Make "Push day" with 2 exercises and 3 sets each; Start from Home opens a workout with those exercises and targets.
2. Put it on Monday: the Monday plan day has the same exercises, the list shows "Mon". Editing the template after that leaves Monday unchanged.
3. Save a past visit with warm-up sets as a template: warm-ups are not in it.
4. A template made on the phone shows on the web after sync; deleting it removes it on both.
5. Typecheck, lint and tests pass in CI; Android and web show the same flow.

## May touch
`app/src/plan/`, a new `app/src/templates/` folder, `app/src/history/visit-view.tsx`, `app/src/workout/home-view.tsx`, routes in `app/src/app/`, one new migration, `app/src/sync/engine.ts`, `server/` only if it has a table allow list, tests, `README.md`, the build record row in `lifecycle.md`.

## Left out
Sharing templates, folders, a template linked live to plan days, rest times stored per template (the exercise's rest time from D26 is used), templates with supersets.

## Reserved IDs
Build record: D44. Next free: D45.

## Open questions
None.
