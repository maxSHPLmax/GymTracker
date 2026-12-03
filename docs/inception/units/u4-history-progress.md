# Unit U4: History and progress

**Status: approved for build (owner: "please implement U4", 3 Dec 2026). Built 3 Dec 2026 on `unit/u4-history-progress` (D27).**

Decisions: D15 (mocks approved as direction), D22 (set types, body weight, negative weights), D23 and D26 (plan and rest do not change here). Mocks: `mocks/v1/History.dc.html` (month calendar, visits, "New best" tag) and `mocks/v1/Progress.dc.html` (best set, estimated 1RM, chart, recent sessions). Visit details and the exercise picker of the Progress tab: `mocks/v2/HistoryDetails.html` (approved, D28). Depends on U1.

## Goal
Look back: see past visits by date, open one to see its exercises and sets, and see how each exercise develops over time.

## Reads first
`CLAUDE.md`; `lifecycle.md` section 4 (features 5 and 6) and decisions D22 to D26; `units/u1-workout.md` Builder notes (what counts as a done set and as volume); the History and Progress tab files in `app/src/app/(tabs)/`; Expo docs for any chart or drawing API used.

## What to build
1. **History tab** per the mock: month title with the visit count, a month calendar with the trained days filled, previous and next month, a list of the visits of the shown month (name, date, exercises, duration, sets, volume). Tapping a day with a visit scrolls to or opens it. A "New best" tag on a visit that set a new best estimated 1RM for any exercise (definition: open question 2).
2. **Visit details:** exercises in order with all their done sets (kg × reps, warm-up marked), duration, volume, notes. Rename the visit, delete the visit (soft delete), "Repeat this workout" (same as U1's repeat last, for any visit).
3. **Progress tab:** a list of exercises that have at least one finished visit (search box, newest first), tapping one opens its page per the mock: best set, estimated 1RM, heaviest weight, a chart with three views (Est. 1RM, Volume, Best weight) and a range switch (3 months default, plus 1 month, 1 year, All), and the recent sessions with their sets and the session's 1RM.
4. **Calculations (pure functions with tests):**
   - Estimated 1RM per set = kg × (1 + reps / 30) (Epley; the mock's 72.5 × 8 gives 91.8). Sets with 0 reps, warm-up sets, undone sets and non-positive weights are ignored. An exercise's session 1RM is the best of its sets.
   - Volume of a session = sum of kg × reps over done, non-warm-up sets with positive weight (as in U1).
   - Best weight = the heaviest done, non-warm-up set. For assisted exercises (negative weights, D22) the best is the least assistance, so -10 beats -20, and the chart shows the assistance as a negative number.
   - Body-weight sets (empty kg) count reps only: the page shows best reps instead of 1RM and has no volume or 1RM chart view.
5. **Chart:** drawn to scale, labels from the data, readable in the app's dark theme, on Android and web; no network.
6. **Tests:** the calculation functions on fixtures (normal, warm-up, assisted, body weight, deleted rows, empty exercise); store queries (visits of a month, sessions of an exercise); screens render with sample data; Android and web checked.

## Acceptance criteria
1. The calendar marks exactly the days that have a finished, not deleted visit, and the list matches the month shown.
2. A visit's details match what was logged in U1; deleting a visit removes it from History and from every chart.
3. For Bench press with the sets of the mock, best set 72.5 × 8, Est. 1RM 91.8 kg.
4. Warm-up and undone sets never appear in best set, 1RM or volume.
5. An assisted exercise (-20 × 8, then -15 × 8) shows -15 as the best weight.
6. The chart's range switch changes the points shown; with one session the page shows it without a broken chart.
7. Typecheck, lint and tests pass in CI; the APK and the web build show the same screens.

## May touch
`app/src/` (History and Progress tabs, a visit details route, an exercise progress route, calculation module, store queries, a chart component), `app/src/**/__tests__/`, `app/package.json` only for a chart or drawing dependency **[see open question 3]**, `README.md`, the build record row in `lifecycle.md`.

## Left out
Export and import (CSV), body weight tracking, per-muscle statistics, sharing, personal records page, goals, sync (U5), the exercise library screens (U3).

## Reserved IDs
Build record: D27. Answers to the open questions: D28. Next free after this: D29.

## Open questions
1. The visit details screen and the exercise picker of the Progress tab are not in the approved mocks. Drawn and approved as `mocks/v2/HistoryDetails.html`. **Answered: as proposed (owner, 3 Dec 2026, D28).**
2. "New best" tag: a visit that contains a new best estimated 1RM for any exercise (compared with all earlier visits; the first time an exercise is done does not count). **Answered: as proposed (owner, 3 Dec 2026, D28).**
3. Chart: proposed `react-native-svg` (works on Android and web, part of the Expo ecosystem) with hand-written scales; no chart library. **Answered: as proposed (owner, 3 Dec 2026, D28).**
4. Weight-only or time exercises (planks): the page shows the best duration and no 1RM. Proposed as stated; confirm. **Answered: as proposed (owner, 3 Dec 2026, D28).**

## Builder notes
- Code: `app/src/history/` (`stats.ts` pure calculations, `history.ts` store reads, `chart.tsx`, `history-view.tsx`, `visit-view.tsx`, `progress-view.tsx`, `exercise-progress-view.tsx`); routes `/visit` and `/exercise-progress`; `repeatWorkout` in `workouts.ts` (repeat last uses it). No migration.
- How an exercise is measured comes from its whole history: weight (some set with positive kg), assisted (only negative kg), body weight (reps only) or time (kind `time` or only durations). Tiles and chart views follow: weight shows Best set, Est. 1RM, Heaviest and the views Est. 1RM, Volume, Best weight; assisted shows Best weight and Best reps; body weight Best reps; time Best time.
- "Best set" is the set with the best estimated 1RM, so it can differ from Heaviest (as in the mock: 72.5 × 8 and 80 kg).
- "New best" compares with strictly earlier visits; an equal 1RM is not a new best. Visit details tag each exercise that set it ("New best 1RM").
- Calendar weeks start on Monday (as the mock and Home). The next-month button stops at the current month. Tapping a day with one visit opens it; with several it scrolls to them.
- The range switch is the "3 months" link next to the views; tapping it shows 1 month, 3 months, 1 year and All. The range counts back from today.
- Visit details show done sets only. Recent visits on Home now open their details too (long press still deletes).
- U1 has no way to log a duration yet, so the time mode only shows once durations exist (U3 or later).
- Not checked on an Android device: the screens were checked in the browser and the APK is built by CI.
