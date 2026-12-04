# Unit U10: Weekly goal

**Status: proposed (waiting for the owner's "please implement U10").**

Decisions: D22 (weekly goal fixed at 3, replaced here), D30 (synced settings), D39 (weekly goal rules). Mock: `mocks/v2/HomeTemplates.html` screens 1 (Home, visits tile "2 / 4" with a goal bar) and 2 (Weekly goal sheet). Depends on U1, U5.

## Goal
Set how many gym visits a week you aim for, instead of the fixed 3.

## Reads first
`CLAUDE.md`; `lifecycle.md` D22, D30, D39; `app/src/workout/workouts.ts` (`WEEKLY_GOAL`, `weekSummary`); `app/src/workout/home-view.tsx`; `app/src/sync/engine.ts` (`SYNCED_SETTINGS`); `app/src/rest/rest.ts` (how `rest_warmup_s` is stored, as the pattern for a setting).

## What to build
1. **Setting `weekly_goal`:** whole number 1 to 7, default 3, stored like `rest_warmup_s` and added to `SYNCED_SETTINGS` (and the server allow list if there is one).
2. **Home:** the visits tile reads "2 / 4" with "visits" and a small bar of one segment per goal visit, filled per visit this week (mock screen 1). Tapping the tile opens the Weekly goal sheet.
3. **Weekly goal sheet** (mock screen 2): title, "Gym visits per week, Monday to Sunday.", a − and + stepper (stops at 1 and 7), Done. A change is saved at once.
4. **Past weeks:** only the current week shows a goal today, so one setting is enough. A change counts from the current week (D39). If any existing screen shows goals for past weeks, stop and write it under Open questions.
5. **Tests:** setting default, limits, sync of the setting, `weekSummary` with the new goal, the sheet.

## Acceptance criteria
1. A new install shows "0 / 3". Setting 4 shows "x / 4" on Home after a restart.
2. − stops at 1 and + stops at 7.
3. The goal set on the phone shows on the web after sync, and the other way round.
4. Typecheck, lint and tests pass in CI; Android and web show the same flow.

## May touch
`app/src/workout/` (workouts, home view), a new small sheet component, `app/src/sync/engine.ts` (`SYNCED_SETTINGS`), `server/` only for a settings allow list, tests, `README.md`, the build record row in `lifecycle.md`.

## Left out
Goals other than visits (sets, minutes), streaks, reminders, a history of goals per week.

## Reserved IDs
Build record: D42. Next free: D45.

## Open questions
None.
