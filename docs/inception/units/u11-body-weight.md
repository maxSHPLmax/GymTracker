# Unit U11: Body weight

**Status: proposed (waiting for the owner's "please implement U11").**

Decisions: D6 (kg), D22 (BW sets count 0 kg in volume, unchanged), D28 (charts with react-native-svg), D40 (body weight rules). Mock: `mocks/v2/HomeTemplates.html` screens 1 (Home card), 3 (Body weight screen) and 4 (Log weight sheet). Depends on U4, U5.

## Goal
Log your body weight and see the trend on Home and in a chart.

## Reads first
`CLAUDE.md`; `lifecycle.md` D6, D22, D28, D40; `app/src/store/migrations.ts`; `app/src/history/chart.tsx` and `exercise-progress-view.tsx` (chart and range switch to reuse); `app/src/sync/engine.ts` (synced tables); `app/src/workout/home-view.tsx`.

## What to build
1. **Table `body_weight`** (new migration): id, `day` (local date `YYYY-MM-DD`), `kg` (number, one decimal), created_at, updated_at, deleted_at. One live row per day: logging a day that has an entry updates that row. Synced like the other tables; if two devices log the same day, the later `updated_at` wins and the other row is soft-deleted (same idea as the plan_day conflict rule in the sync engine).
2. **Home card "Body weight"** below "This week" (mock screen 1): latest value with "today" or its date, the change against the entry closest to 30 days earlier ("−1.2 kg in 30 days"; left out when there is no older entry), a small line of the last 30 days, "+ Log". Tapping the card opens the Body weight screen; "+ Log" opens the Log weight sheet. With no entries the card says "Log your weight to see the trend." and shows "+ Log".
3. **Body weight screen** (mock screen 3): latest value and change, range switch 1M, 3M, 1Y, All (default 3M), line chart with the last point marked, tiles lowest, highest, average for the range, list of entries newest first. Tap an entry to edit it (Log weight sheet with that date), long press to delete it with a confirm.
4. **Log weight sheet** (mock screen 4): date (default today, can be changed to a past day; no future days), weight in kg with a dot or comma, Save. Accepted range 20 to 300 kg.
5. **Tests:** migration on the previous version, one-per-day rule, change over 30 days, range stats, sync and same-day conflict, the screens.

## Acceptance criteria
1. Log 82.0 for today, then 81.6 for today: one entry, 81.6.
2. Entries 82.8 (30 days ago) and 81.6 (today): Home shows "−1.2 kg in 30 days".
3. An entry logged on the phone shows on the web after sync; deleting it removes it on both.
4. BW sets and volume do not change.
5. Typecheck, lint and tests pass in CI; Android and web show the same flow.

## May touch
`app/src/` (new `bodyweight/` folder, home view, routes for the new screen), one new migration, `app/src/sync/engine.ts` (table list), `server/` only if it has a table allow list, tests, `README.md`, the build record row in `lifecycle.md`.

## Left out
lb (D6), body fat and other measurements, a goal weight, reminders, using this weight for BW sets in volume, import from scales or health apps.

## Reserved IDs
Build record: D43. Next free: D45.

## Open questions
None.
