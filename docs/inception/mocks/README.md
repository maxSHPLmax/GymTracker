# Approved mocks

Static HTML mocks with synthetic data, kept as a record of what the owner approved before each build. The decision log in `lifecycle.md` is the source of truth; if a mock and the log disagree, the log wins.

Approved as the V1 direction (D15, owner, 2 Dec 2026; copied here as files): Home, Active workout with rest timer, Add exercise, History, Exercise progress. They live in a Claude design artifact, https://claude.ai/artifact/D8q392dRqPQnfaLJNWT3n6, and are copied here when approved.

| File | Screen | Decision |
|---|---|---|
| `v1/Main.dc.html` | Home (start workout, week, recent visits) | D15 |
| `v1/Workout.dc.html` | Active workout with sets and rest timer | D15 |
| `v1/Library.dc.html` | Add exercise (library) | D15 |
| `v1/History.dc.html` | History (month calendar and visits) | D15 |
| `v1/Progress.dc.html` | Exercise progress (best set, 1RM chart) | D15 |

The `.dc.html` files are sources of Claude design artboards (390 × 844, dark theme, synthetic data). They render in the design artifact linked above, not by opening the file in a browser. Next mocks are saved the same way after the owner's "Looks good".

Approved later, as plain self-contained HTML (open the file in a browser; fonts load from Google Fonts, the layout works without them):

| File | Screens | Decision |
|---|---|---|
| `v2/WeekPlan.html` | Week plan: Plan tab, edit a planned day, Home on a planned day, today's workout before Start | D23 |
