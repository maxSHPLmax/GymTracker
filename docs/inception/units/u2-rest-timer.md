# Unit U2: Rest timer

**Status: proposed (design session, 3 Dec 2026). Not approved for build. Build only after the owner says "please implement U2" and this line is changed.**

Decisions: D15 (rest bar in `mocks/v1/Workout.dc.html`), D22 (set types), D23 (plan), D26 (rest time per exercise; mock `mocks/v2/RestTimer.html`, screens A to D, approved by the owner on 3 Dec 2026). Depends on U1; U6 is built and only changes how a workout is opened.

## Goal
After a set is ticked, a rest countdown runs with the exercise's own rest time. It alerts you with sound and vibration at the end, also when the screen is off or the app is in the background on Android.

## Reads first
`CLAUDE.md`; `lifecycle.md` section 4 (feature 3) and D26; the U1 workout screen and store; `units/u6-week-plan.md` (Builder notes); the Expo docs for the installed SDK for every API used (notifications, haptics, audio, background behaviour).

## What to build
1. **Rest time per exercise (D26):** a nullable rest time in seconds on the exercise (new migration); empty means the default of 90 s. It is set from a "Rest 1:30" chip on each exercise card in the workout screen and in the plan day editor, through a sheet (screen D) with presets 1:00, 1:30, 2:00, 3:00 and −15 / +15 (range 0:15 to 10:00). The time belongs to the exercise, so it is the same in every workout and in the plan.
2. **Start:** ticking a set done starts a rest with that exercise's rest time. Ticking another set during a rest restarts it with the new set's exercise. Unticking the set that started the rest stops it. Ticking is only possible after Start (U6), so a ready workout never starts a rest. Warm-up sets **[see open question 2]**.
3. **Rest bar** (screen A), fixed at the bottom of the workout screen: "Rest · after <exercise> set <n>", the remaining time (mm:ss), a bar of time used, −15, +15, Skip. −15 and +15 change the running rest only; −15 to zero ends it. The Home "Resume" button shows the remaining rest next to the workout time.
4. **Rest over** (screen B): sound and vibration (each if switched on), the bar turns green and reads "Go: <exercise> set <n>" for the next set that is not done (the next exercise's first open set when the exercise is complete; "Rest over" when nothing is left), the next set row is outlined, and the bar counts the extra time (+mm:ss) until the next tick or Dismiss.
5. **Android in the background and with the screen off** (screen C): the end time is stored as an absolute timestamp, so the bar shows the true remaining time after the app was killed. While resting, a quiet notification shows when the rest ends, with "+15 s" and "Skip" actions. At the end time a scheduled local notification rings and vibrates: "Rest over: <exercise> set <n>", with the set's kg × reps. Both are cancelled or replaced on Skip, ±15, a new tick, Finish and Discard. Phone silent mode is respected.
6. **Web:** countdown, end sound and vibration (where the browser supports it) while the tab is open; the page title shows the remaining time. No web notifications.
7. **Sound and vibration switches** (screen D, below the rest time; default on) apply to all exercises and are stored in the `settings` table.
8. **Permissions:** ask for the Android notification permission when the first rest starts, not at app start. If refused, the in-app countdown still works and the bar says that alerts with the screen off are off.
9. **Tests:** pure timer logic (start, ±15, skip, restart, unticking, remaining and extra time from the timestamp), rest time per exercise in the store (default, change, used in workout and plan), next-set label, notification scheduling and cancelling through a mock; screen tests for the bar and the sheet; Android and web checked.

## Acceptance criteria
1. Set Squat to 2:00 and Pull-up to 1:30 from their chips: ticking a Squat set starts 2:00, ticking a Pull-up set restarts at 1:30; the Squat chip shows 2:00 in the plan editor and in tomorrow's workout too.
2. An exercise never set shows 1:30.
3. −15, +15 and Skip work and change only the running rest.
4. At zero the phone vibrates and plays the sound; the bar names the next set and counts extra time until the next tick or Dismiss.
5. With the screen off and the app in the background (Android) the end notification rings and vibrates; "+15 s" and "Skip" on the resting notification work.
6. Killing and reopening the app during a rest shows the correct remaining time.
7. Skip, Finish, Discard and a new tick leave no stray notification.
8. With the notification permission refused, nothing crashes and the in-app countdown works.
9. Typecheck, lint and tests pass in CI; the APK and the web build show the same flow.

## May touch
`app/src/` (workout screen, plan day editor chip, Home Resume button, a rest timer module, settings access, one migration), `app/src/**/__tests__/`, `app/app.json` or `app.config` and `package.json` for notification and haptics setup (installed with `npx expo install`), `README.md`, the build record row (D25) in `lifecycle.md`.

## Left out
One global default rest time and a Settings screen (replaced by D26: the default is a fixed 90 s for exercises without their own time); interval and circuit timers; a live countdown on the lock screen; wearables; web notifications; sync (U5); the lb setting (D6).

## Reserved IDs
Build record: D25. Next free after this: D27.

## Open questions
1. **Closed by D26:** the rest time is edited per exercise from the chip sheet (screen D); sound and vibration switches are on the same sheet. No Settings screen in U2.
2. Do warm-up sets start a rest? Recommended: yes, with half the exercise's rest time rounded to 15 s (0:45 for 1:30), because the step from warm-up to working weight needs less rest. **[TBD, owner]**
3. Sound: a short beep bundled in the app (no download, no third-party audio, no licence issue). Recommended: yes. **[TBD, owner]**
