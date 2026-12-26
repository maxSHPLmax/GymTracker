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

Week plan (owner "PC mock looks good", 3 Dec 2026, D23). A normal web page: open it in a browser.

| File | Screen | Decision |
|---|---|---|
| `v2/Plan.html` | Plan tab (Mon to Sun), edit a planned day, Home on a planned day, today's workout before Start | D23 |

Rest timer (owner, 3 Dec 2026, D26):

| File | Screen | Decision |
|---|---|---|
| `v2/RestTimer.html` | Resting, rest over, locked phone, rest time per exercise | D26 |

| `v2/HistoryDetails.html` | Visit details, Progress exercise picker (owner "looks good", 3 Dec 2026) | D28 |
| `v2/Account.html` | Account and sync screen (signed out, synced, server not reachable) | D30 |
| `v2/Library.html` | Exercises tab, exercise form (owner "looks good", 3 Dec 2026) | D32 |
| `v2/Cardio.html` | Cardio: library chip, cardio set row, exercise form, progress page (owner "looks good", 4 Dec 2026) | D37 |
| `v2/HomeTemplates.html` | Home with weekly goal and body weight, weekly goal sheet, Body weight screen, log weight, Plan Templates tab, template editor and Save as template (owner "ok", 4 Dec 2026) | D39, D40, D41 |
| `v2/Languages.html` | English, Polish and Russian: Settings with Language, Language sheet, Home, workout with rest timer, Exercises, exercise names (owner "looks good", 26 Dec 2026) | D45 |
