# Unit U2: Rest timer

**Status: proposed (design session, 3 Dec 2026). Not approved for build. Build only after the owner says "please implement U2" and this line is changed.**

Decisions: D3 to D15 as recorded, D22 (set types), D23 (plan). Mock: `mocks/v1/Workout.dc.html` (the rest bar at the bottom: "Rest · after Bench press set 2", countdown, −15, +15, Skip), approved in D15. Depends on U1 (and U6, which only changes how a workout is opened).

## Goal
After a set is ticked, a rest countdown runs. It alerts you with sound and vibration at the end, also when the screen is off or the app is in the background on Android.

## Reads first
`CLAUDE.md`; `lifecycle.md` section 4 (feature 3) and the decision log; the U1 workout screen and store; the Expo docs for the installed SDK for every API used (notifications, haptics, audio, background behaviour).

## What to build
1. **Start:** ticking a set done starts a rest countdown of the default rest time (90 s, setting below). Ticking another set during a countdown restarts it. Unticking a set does not stop a running countdown. Warm-up sets start a rest too **[see open question 2]**.
2. **Rest bar** per the mock, fixed above the tab area on the workout screen: label with the exercise and set, the remaining time (mm:ss), −15, +15, Skip. −15 never goes below 0 (ending the rest); +15 has no upper limit below 99:59.
3. **End of rest:** vibration pattern and a short sound, a visible "Rest over" state until dismissed or the next set is ticked.
4. **Works with the screen off and in the background (Android):** the end time is stored as an absolute timestamp and a local notification is scheduled for it (sound and vibration), cancelled on Skip, on restart of the countdown, and on Finish. On return to the app the bar shows the true remaining time from the timestamp, so it survives the app being killed.
5. **Web:** the countdown, end sound and vibration (where the browser supports it) run while the tab is open; the page title shows the remaining time. No push notifications on web in U2.
6. **Setting:** default rest time (30 s to 5 min in steps of 15 s, default 90 s), stored in the existing `settings` table (key `rest_default_s`), plus switches for sound and vibration (default on). Where the setting is edited **[see open question 1]**.
7. **Permissions:** ask for the Android notification permission when the first rest starts, not at app start; if refused, the in-app countdown still works and the bar says that background alerts are off.
8. **Tests:** pure timer logic (start, adjust, skip, restart, remaining time from the timestamp, midnight and clock edge cases), settings read and write, notification scheduling through a mock; Android and web checked.

## Acceptance criteria
1. Tick a set: the rest bar starts at the default time and counts down; −15, +15 and Skip work.
2. At zero the phone vibrates and plays the sound; with the screen off and the app in the background the notification does the same.
3. Killing and reopening the app during a rest shows the correct remaining time.
4. Skip, Finish and a new tick cancel the pending notification (no stray alert afterwards).
5. Changing the default rest time applies to the next rest, not the running one.
6. With the notification permission refused, nothing crashes and the in-app countdown works.
7. Typecheck, lint and tests pass in CI; APK and web build show the same flow.

## May touch
`app/src/` (workout screen, a rest timer module, settings access, one settings screen), `app/src/**/__tests__/`, `app/app.json` or `app.config` for notification setup and permission, `README.md`, the build record row in `lifecycle.md`.

## Left out
Per-exercise rest times, interval and circuit timers, a lock-screen live countdown, wearables, notifications on web, sync (U5), the lb setting (D6).

## Reserved IDs
Build record: D25. Next free after this: D26.

## Open questions
1. Where is the default rest time edited? There is no settings screen yet. Proposed: a small "Settings" screen reached from a gear icon on the Home header, holding rest time, sound and vibration (later also units). **[TBD, owner]**
2. Do warm-up sets start a rest? Proposed: yes, but with a shorter rest of half the default (rounded to 15 s). **[TBD, owner]**
3. Sound: a short built-in beep generated or bundled in the app, no third-party audio. Proposed: yes (no download, no licence issue). **[TBD, owner]**
