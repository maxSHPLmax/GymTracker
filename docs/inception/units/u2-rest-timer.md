# Unit U2: Rest timer

**Status: approved for build (owner: "please implement U2", 3 Dec 2026). Built 3 Dec 2026 on `unit/u2-rest-timer` (D25).**

Decisions: D15, D22 (set types), D23 (plan), D26 (rest time per exercise). Mocks: `mocks/v2/RestTimer.html` (screens A to D and the rules at its top; approved by the owner, D26) and `mocks/v1/Workout.dc.html` (the original rest bar, D15). Where they differ, `RestTimer.html` wins. Depends on U1 (and U6, which only changes how a workout is opened).

## Goal
After a set is ticked, a rest countdown runs. It alerts you with sound and vibration at the end, also when the screen is off or the app is in the background on Android.

## Reads first
`CLAUDE.md`; `lifecycle.md` section 4 (feature 3) and the decision log; the U1 workout screen and store; the Expo docs for the installed SDK for every API used (notifications, haptics, audio, background behaviour).

## What to build
1. **Start:** ticking a set done starts a rest of that exercise's rest time. Ticking another set restarts it. Unticking a set stops a running rest. Warm-up sets start a rest too, with a fixed 0:45 **[see open question 1]**.
2. **Rest per exercise (D26):** each exercise has its own rest time, default 1:30, stored as `rest_s` on the `exercise` row (new migration, nullable, null means 90 s). The chip "Rest 1:30" on the exercise card opens the sheet of screen D (presets 1:00, 1:30, 2:00, 3:00, ±15, range 0:15 to 5:00). The time is used for that exercise in every workout and in the plan (U6 needs no change: the plan reads the exercise's time). Sound and vibration are two global switches on the same sheet, stored in `settings` (`rest_sound`, `rest_vibrate`, default on). No separate Settings screen.
3. **Rest bar** (screen A): at the bottom of the workout screen: "Rest · after <exercise> set <n>", remaining time, a progress bar, −15, +15 (this rest only) and Skip. −15 never goes below 0 (that ends the rest); the maximum is 99:59.
4. **Rest over** (screen B): vibration and a short sound once; the bar turns green, names the next set ("Go: Squat set 3"), counts the extra time (+0:08) and stays until the next set is ticked or Dismiss is tapped.
5. **Screen off and background (Android, screen C):** the end time is stored as an absolute timestamp. A quiet ongoing notification shows the end time with +15 s and Skip; at the end a notification rings and vibrates (phone silent mode respected). Both are cancelled or replaced on Skip, restart, Dismiss and Finish. On return to the app the bar shows the true remaining time from the timestamp, so it survives the app being killed.
6. **Web:** the countdown, sound and vibration (where the browser supports it) run while the tab is open; the page title shows the remaining time. No notifications on web in U2.
7. **Permissions:** ask for the Android notification permission when the first rest starts, not at app start; if refused, the in-app countdown still works and the bar says that background alerts are off.
8. **Tests:** pure timer logic (start, adjust, skip, restart, remaining time from the timestamp, midnight and clock edge cases), settings read and write, notification scheduling through a mock; Android and web checked.

## Acceptance criteria
1. Tick a set: the rest bar starts at the default time and counts down; −15, +15 and Skip work.
2. At zero the phone vibrates and plays the sound; with the screen off and the app in the background the notification does the same.
3. Killing and reopening the app during a rest shows the correct remaining time.
4. Skip, Finish and a new tick cancel the pending notification (no stray alert afterwards).
5. Changing an exercise's rest time applies to the next rest, not the running one, and is remembered in later workouts and in the plan.
6. With the notification permission refused, nothing crashes and the in-app countdown works.
7. Typecheck, lint and tests pass in CI; APK and web build show the same flow.

## May touch
`app/src/` (workout screen, a rest timer module, the exercise rest sheet, settings access, one migration), `app/src/**/__tests__/`, `app/app.json` or `app.config` for notification setup and permission, `README.md`, the build record row in `lifecycle.md`.

## Left out
A global Settings screen, interval and circuit timers, a lock-screen live countdown, wearables, notifications on web, sync (U5), the lb setting (D6).

## Reserved IDs
Build record: D25. Next free after this: D27. Owner's choice of mock and per-exercise rest: D26.

## Open questions
1. Warm-up sets: start a rest with a fixed 0:45 (proposed in the mock). The owner did not answer; the builder used 0:45 (constant `WARM_UP_REST_S` in `app/src/rest/rest.ts`). **Provisional, owner to confirm.**
2. Sound: a short built-in beep bundled with the app, no third-party audio. The builder generated a synthetic two-tone beep (`app/assets/sounds/rest_end.wav`). **Provisional, owner to confirm.**

## Builder notes
- Code: `app/src/rest/` (`rest.ts` timer logic and store access, `service.ts` actions, `notifier.native.ts` Android notifications, `notifier.ts` no-op on web, `alert.ts` sound and vibration, `rest-bar.tsx`, `rest-sheet.tsx`). Migration 5 adds `exercise.rest_s` (15 to 300 s, null = 90 s).
- The running rest is stored in `settings` as `rest_state` (JSON with the absolute end time), so it survives the app being killed.
- Android notification channels cannot change after creation, so there are four end channels (sound and vibration on or off) plus a quiet "Resting" channel; the switches pick the channel.
- In the foreground the notifications stay in the shade without a banner or sound; the in-app bar alerts instead.
- When the rest ends with the app in the background, the "Resting" notification stays until the app is opened again, then it is cleared.
- When no set is left, the green bar says "Rest over" instead of "Go: ...".
- Fix (3 Dec 2026, owner report "no sound and no vibration on the locked screen"): the end alert is scheduled with `delivery: 'alarmClock'` (Android `setAlarmClock()`), which the system does not defer while the screen is off; a plain exact alarm can be deferred by minutes on some phones. While a rest runs the status bar shows an alarm icon. At the first rest the app also checks the exact alarm permission and, on Android 12, opens the system screen to allow it.
- Fix (3 Dec 2026, owner: the alert rang with the locked screen, then a second time on unlocking): the rest bar plays its own alert only when the app is active and the rest ended at most 3 s ago (`shouldPlayInApp` in `rest.ts`); otherwise the Android notification has already rung. Web keeps playing in the open tab, because it has no notification.
- Not verified on a device: notifications, +15 s and Skip from the notification (especially with the app killed), exact alarm timing and silent mode. Checked in the browser (web) and by tests with a mock notifier.
