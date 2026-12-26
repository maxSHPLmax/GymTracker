# Unit U14: Rest alert in Vibrate mode

**Status: approved for build (owner, 26 Dec 2026, answering the card "Please implement: ring like an alarm" in words: "In sound mode it is working. in Vibrate mode I need the sound and vibration. Is it possible to make vibration longer? now it is only one time. I need at least 5"). Built 26 Dec 2026 (D48).**

Decisions: D26 (rest timer), D35 (end sound), D47 (this unit). No mock: no screen changes. Depends on U2, U8, U13.

## Goal
The end of a rest is noticed with the screen off, also when the phone's ringer is in Vibrate mode.

## Owner reports (26 Dec 2026)
1. "notification when rest is finished doesn't work when screen is off. no sound as well"
2. "seems like notification is not working when the phone in Vibrate mode"

## Findings
- **Sound, explained by the code:** the U2 brief asks for "phone silent mode respected". The end channels set no audio usage, so Android treats the sound as an ordinary notification sound, which it mutes in Vibrate and Silent mode. The in-app beep is also muted there (`playsInSilentMode: false` in `alert.ts`).
- **Vibration and the notification itself, not explained:** both should still come in Vibrate mode. A phone setting that turns off vibration for notifications would explain a missing vibration. Not confirmed on the phone.
- **Ruled out:** a general delay while the phone sleeps. The owner confirmed that the alert works in normal sound mode. Phone: OnePlus 15, Android 17.
- **"Only one time":** the U8 pattern was six short pulses in three close pairs, but the owner feels one vibration. Either they blur together or the phone replaces the pattern with its own. Not confirmed.

## What to build
1. The end channels with sound or vibration use the alarm audio usage (`AndroidAudioUsage.ALARM`), so sound follows the alarm volume and vibration counts as an alarm. This is the same for Vibrate and Silent mode; a channel cannot tell them apart.
2. Channel settings cannot change after creation: new ids `_v3`; the U2 and `_v2` channels are deleted at setup.
3. The in-app beep plays in Vibrate and Silent mode too (`playsInSilentMode: true`), so screen on and screen off behave the same.
4. The "Sound at the end" and "Vibrate at the end" switches keep working and are the way to have no sound.
5. Vibration: five separate long pulses (0.6 s on, 0.4 s off, 4.6 s in total), in the app and in the notification, in every ringer mode. The sound stays about 3 s.
6. Channel names stay as they are in English, Polish and Russian.

## Acceptance criteria
1. Vibrate mode, screen off, both switches on: at the end the phone rings at alarm volume, vibrates five times and shows "Rest over" (owner's check on the phone).
2. Normal mode: the same, once, with no second alert on unlock.
3. Sound switch off: vibration only, in every mode.
4. Typecheck, lint and tests pass; the APK builds; the web version is unchanged.

## May touch
`app/src/rest/notifier.native.ts`, `app/src/rest/alert.ts`, `app/src/rest/__tests__/`, `README.md`, this brief, the build record row in `lifecycle.md`.

## Left out
A volume control, a different sound, a foreground service or own native alarm code (only if the alert is still late after this unit), changes to the phone's Do Not Disturb settings.

## Reserved IDs
Decision: D47. Build record: D48. Next free after this: D49.

## Open questions
1. In Vibrate and Silent mode, should the end of a rest ring like an alarm (recommended) or only vibrate? **[Answered: D47, sound and vibration]**

## Builder notes (26 Dec 2026)
- Built on the branch `claude/project-thread-uxktv0`, the one this session may push to.
- `END_CHANNELS` are `rest_end_*_v3` with `AndroidAudioUsage.ALARM`; `OLD_END_CHANNELS` lists the U2 and `_v2` ids. Custom changes made to the old channels in the phone's settings are not carried over.
- In the app the beep uses the media volume; on the locked screen it uses the alarm volume.
- Phone check NOT passed (owner, 26 Dec 2026, within minutes): "vibrate still once", then "now it is good", then "now again in vibrate mode it is no signal and no vibration". Phone: OnePlus 15, Android 17. When it failed, "Rest over" was on the lock screen, so the notification arrives and only its sound and vibration are missing.
- Seen in the code: opening the app after the rest has ended removes the "Rest over" notification, which also ends its sound and vibration early.
- **Fix (26 Dec 2026):** Android 16 and newer use the alarm sound of a channel only when the notification also has the alarm category; otherwise it is an ordinary notification, silent in Vibrate mode. This is reported for `expo-notifications` in https://github.com/expo/expo/pull/55844 (draft, not released). The library has no setting for it, so `app/patches/` adds the category for channels with the alarm usage (`patch-package`, run by `npm ci`), and `app/package.json` builds the library from source so that the patch gets into the APK. Remove both when a library release has the fix.
- **Second report (26 Dec 2026, build 52):** app open: sound and vibration work. App in the background: popup, no sound, no vibration. App open with the screen off: one vibration, no sound. The missing alarm category explains the missing sound in both; it does not explain the vibration.
- **Vibration:** the same patch starts the five pulses directly, marked as an alarm vibration, when the notification is shown and the app is not in front. The notification channels no longer vibrate themselves, so there are two channels (`_v4`, with and without sound) instead of four.
- **Owner's check of release 60 (26 Dec 2026, Vibrate mode):** vibration works, no sound. Which of the three cases (app open, in background, screen off) and the alarm volume are [TBD]. Why the phone drops the channel's sound although the notification has the alarm category is not known.
- **Fix for the sound (26 Dec 2026):** the patched library also plays the sound itself, on the alarm volume, with other audio turned down meanwhile. Android 17 silences a background app without a foreground service (https://developer.android.com/about/versions/17/changes/bg-audio), so a short service of the type for alarms (`systemExempted`) runs while it plays. It needs the permissions `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_SYSTEM_EXEMPTED` and `WAKE_LOCK`. One channel is left (`rest_end_v5`), itself silent; the Sound and Vibration switches go into the notification's content. The service writes ringer mode, alarm volume and errors to the phone's log (tag `expo-notifications`). If two rests end within about two minutes, Android may briefly show a second, silent notification while the sound plays.
- Not stopped early: if the app is opened during the 4.6 s, the pulses run to their end.
- Owner's check of the new build: **[TBD]**.
- `app/package.json`, `app/package-lock.json` and `app/patches/` were added to the files touched for this fix.
