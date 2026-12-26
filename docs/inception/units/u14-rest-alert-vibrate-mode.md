# Unit U14: Rest alert in Vibrate mode

**Status: proposed (26 Dec 2026). Not approved for build.**

Decisions: D26 (rest timer), D35 (end sound), D47 (reserved: the owner's answer to open question 1). No mock: no screen changes. Depends on U2, U8, U13.

## Goal
The end of a rest is noticed with the screen off, also when the phone's ringer is in Vibrate mode.

## Owner reports (26 Dec 2026)
1. "notification when rest is finished doesn't work when screen is off. no sound as well"
2. "seems like notification is not working when the phone in Vibrate mode"

## Findings
- **Sound, explained by the code:** the U2 brief asks for "phone silent mode respected". The end channels set no audio usage, so Android treats the sound as an ordinary notification sound, which it mutes in Vibrate and Silent mode. The in-app beep is also muted there (`playsInSilentMode: false` in `alert.ts`).
- **Vibration and the notification itself, not explained:** both should still come in Vibrate mode. A phone setting that turns off vibration for notifications would explain a missing vibration. Not confirmed on the phone.
- **Not ruled out:** the phone delays the alert while it sleeps, whatever the ringer mode. The owner has not yet said whether the alert works in normal sound mode. Phone model and Android version: **[TBD]**.

## What to build (if open question 1 is answered "ring like an alarm")
1. The end channels with sound or vibration use the alarm audio usage (`AndroidAudioUsage.ALARM`), so sound follows the alarm volume and vibration counts as an alarm. This is the same for Vibrate and Silent mode; a channel cannot tell them apart.
2. Channel settings cannot change after creation: new ids `_v3`; the U2 and `_v2` channels are deleted at setup.
3. The in-app beep plays in Vibrate and Silent mode too (`playsInSilentMode: true`), so screen on and screen off behave the same.
4. The "Sound at the end" and "Vibrate at the end" switches keep working and are the way to have no sound.
5. Channel names stay as they are in English, Polish and Russian.

## Acceptance criteria
1. Vibrate mode, screen off, both switches on: at the end the phone rings at alarm volume, vibrates and shows "Rest over" (owner's check on the phone).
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
1. In Vibrate and Silent mode, should the end of a rest ring like an alarm (recommended) or only vibrate? **[TBD, owner]**
