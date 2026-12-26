# Unit U13: English, Polish and Russian

**Status: approved for build (owner: "please implement", 26 Dec 2026). Built 26 Dec 2026 on `unit/u13-languages` (D46).** Mock and rules approved (owner "looks good", 26 Dec 2026). Build order: before U11 and U12 (owner, 26 Dec 2026: "First of all").

Decisions: D45 (languages), D30 (synced settings), D32 (library), D26 and D35 (rest notifications). Mock: `mocks/v2/Languages.html` (approved, owner "looks good", 26 Dec 2026). Depends on U0 to U10.

## Goal
Use the whole app in English, Polish or Russian, on Android and on the web.

## Reads first
`CLAUDE.md`; `lifecycle.md` D26, D30, D32, D45; the `expo-localization` docs for the installed SDK; `app/src/sync/account-view.tsx`, `sync/engine.ts` (`SYNCED_SETTINGS`), `library/library.ts`, `workout/format.ts`, `rest/notifier.native.ts`, `store/migrations.ts` (built-in exercise ids and names).

## Rules
Decided by the owner: the app is in three languages, EN, PL, RU, and this comes first. Rules 1 to 5 were proposed by the design session and approved by the owner with the mock ("looks good", 26 Dec 2026).

1. **Choice:** a Language setting with four options: Device language (default), English, Polski, Русский. With Device language the app takes the first of EN, PL, RU in the device's or browser's language list, else English.
2. **Place:** the gear on Home opens the same screen as today, renamed from Account to Settings, with a Language row on top and account and sync below it unchanged. It works signed out too. Tapping the row opens the Language sheet; a choice applies at once, without a restart.
3. **Sync:** the choice syncs like the rest settings and the weekly goal. "Device language" syncs as that option, so each device then follows its own language. Trade-off: the phone and the web cannot be set to two different languages by hand.
4. **What is translated:** every text the app writes, including errors, confirm questions, accessibility labels, notifications, the browser tab title, muscle groups, equipment and the 40 built-in exercise names (table below).
5. **What is not translated:** anything the owner typed: own exercises, visit and plan names. The default name "Workout" is translated because it is stored as empty.

## What to build
1. **Texts:** a new `app/src/i18n/` folder with one typed dictionary per language. English defines the keys, so a missing Polish or Russian text fails the typecheck. No translation library; the only new package is `expo-localization`, to read the device language. On Android, read it again when the app returns to the foreground.
2. **Plurals:** a small function of our own per language (EN 1/other; PL 1, 2 to 4, other; RU 1, 2 to 4, other, with the 11 to 14 exceptions). Hermes does not list `Intl.PluralRules` as supported, so do not use it.
3. **Dates and numbers:** replace the fixed `en-GB` with `en-GB`, `pl-PL` or `ru-RU` everywhere. Weights, km and speed show a decimal comma in Polish and Russian; input keeps accepting a dot and a comma. Weeks still start on Monday. Units in Russian: кг, км, км/ч, мин, ч. Body weight "BW" is "MC" in Polish and "СВ" in Russian, the warm-up "W" is "R" and "Р"; the kg field accepts "BW" and the local form.
4. **Built-in exercises:** the display name comes from the exercise id. The database keeps the English name, group and equipment, so there is no migration, and old and new app versions sync with each other.
5. **Search and sorting:** search finds the shown name and the English name, in any case. Sort by the shown name in the chosen language. Do both in TypeScript: SQLite's `LIKE`, `lower` and `NOCASE` ignore case for English letters only, so "жим" would not find "Жим". The unique-name check compares against shown and English names in the same way. The badge initials come from the shown name.
6. **Rest timer:** the running rest, the notifications, their buttons and the Android channel names use the chosen language. The stored rest state must not keep a translated text (store the exercise id and the set, not the wording). A language change during a rest refreshes the notification.
7. **Errors:** code that throws text shown to the owner (sign-in, sync, names) uses the dictionary at the moment it is shown.
8. **Settings screen and Language sheet** as in the mock, screens 1 and 2. On the web, set the page's `lang` attribute.
9. **Layout:** check every screen at 360 px width in all three languages: no cut-off buttons or tab labels. Long exercise names wrap.
10. **Tests:** the choice and its fallback, plurals (0, 1, 2, 5, 11, 12, 21, 22, 25), every built-in exercise id has three names, formats per language, search and sorting with ё, ł and capital letters, sync of the setting, Settings and sheet. Existing tests run in English.

## Acceptance criteria
1. On a device set to Polish, a new install opens in Polish; on a device set to German, in English.
2. Choosing Русский changes the open app at once and stays after a restart.
3. The language chosen on the phone shows on the web after sync, and the other way round.
4. In Polish, "wyciskanie" and "bench" both find Bench press; in Russian, "жим" and "Жим" give the same list.
5. 1, 2, 5, 21 and 22 sets read correctly in Polish (1 seria, 2 serie, 5 serii, 21 serii, 22 serie) and Russian (1 подход, 2 подхода, 5 подходов, 21 подход, 22 подхода).
6. The rest notification and its buttons are in the chosen language.
7. No English text is left on any screen in Polish or Russian, except names the owner typed.
8. Existing visits, plans and own exercises are unchanged.
9. Typecheck, lint and tests pass in CI; Android and web show the same flow.

## May touch
All text in `app/src/`, the new `app/src/i18n/`, `app/package.json` and its lock file, `app/app.json` (the `expo-localization` plugin only), `app/src/sync/engine.ts` (`SYNCED_SETTINGS`), tests, `README.md`, the build record row in `lifecycle.md`. No migration, no `server/` change.

## Left out
Other languages, translating what the owner typed, a separate language per device while synced, the per-app language page in Android's system settings, lb (D6), the installed app's name (stays GymTracker). On the web the OK and Cancel buttons of confirm questions come from the browser, so they follow the browser's language.

## After the build
Needs the new APK on the phone and `deploy/update-web.sh` on the Pi. Update both before choosing a language, because an older app ignores the new setting. U11 and U12, and every later unit, ship their texts in all three languages.

## Exercise names (approved with the mock; the owner can still correct any)
| English | Polski | Русский |
|---|---|---|
| Bench press | Wyciskanie sztangi na ławce | Жим штанги лёжа |
| Incline bench press | Wyciskanie sztangi na ławce skośnej | Жим штанги на наклонной скамье |
| Dumbbell bench press | Wyciskanie hantli na ławce | Жим гантелей лёжа |
| Chest fly | Rozpiętki z hantlami | Разведение гантелей лёжа |
| Dips | Pompki na poręczach | Отжимания на брусьях |
| Push-up | Pompki | Отжимания |
| Pull-up | Podciąganie nachwytem | Подтягивания прямым хватом |
| Chin-up | Podciąganie podchwytem | Подтягивания обратным хватом |
| Lat pulldown | Ściąganie drążka wyciągu górnego | Тяга верхнего блока |
| Barbell row | Wiosłowanie sztangą | Тяга штанги в наклоне |
| Dumbbell row | Wiosłowanie hantlem | Тяга гантели в наклоне |
| Seated cable row | Przyciąganie linki siedząc | Тяга нижнего блока сидя |
| Deadlift | Martwy ciąg | Становая тяга |
| Overhead press | Wyciskanie sztangi nad głowę | Жим штанги стоя |
| Dumbbell shoulder press | Wyciskanie hantli nad głowę | Жим гантелей над головой |
| Lateral raise | Unoszenie hantli bokiem | Махи гантелями в стороны |
| Face pull | Przyciąganie linki do twarzy | Тяга к лицу |
| Barbell curl | Uginanie ramion ze sztangą | Сгибание рук со штангой |
| Dumbbell curl | Uginanie ramion z hantlami | Сгибание рук с гантелями |
| Hammer curl | Uginanie młotkowe | Молотковые сгибания |
| Triceps pushdown | Prostowanie ramion na wyciągu | Разгибание рук на блоке |
| Skull crusher | Wyciskanie francuskie | Французский жим |
| Squat | Przysiad ze sztangą | Приседания со штангой |
| Front squat | Przysiad ze sztangą z przodu | Фронтальные приседания |
| Leg press | Wypychanie nóg na suwnicy | Жим ногами |
| Romanian deadlift | Rumuński martwy ciąg | Румынская тяга |
| Leg curl | Uginanie nóg na maszynie | Сгибание ног в тренажёре |
| Leg extension | Prostowanie nóg na maszynie | Разгибание ног в тренажёре |
| Calf raise | Wspięcia na palce | Подъёмы на носки |
| Hanging leg raise | Unoszenie nóg w zwisie | Подъём ног в висе |
| Plank | Deska (plank) | Планка |
| Running (treadmill) | Bieg na bieżni | Бег на дорожке |
| Running (outdoors) | Bieg na zewnątrz | Бег на улице |
| Walking (incline) | Marsz pod górę | Ходьба в горку |
| Stair stepper | Stepper | Степпер |
| Exercise bike | Rower stacjonarny | Велотренажёр |
| Rowing machine | Ergometr wioślarski | Гребной тренажёр |
| Elliptical | Orbitrek | Эллиптический тренажёр |
| Jump rope | Skakanka | Скакалка |
| Swimming | Pływanie | Плавание |

## Builder notes
- `app/src/i18n/`: `en.ts` defines the keys (`Dict`), `pl.ts` and `ru.ts` must match it; `plural.ts`; `exercises.ts` (names by id); `index.ts` (current language, `useT()` in components, `tr()` elsewhere, search and sorting); `language.ts` (setting and device); `language-row.tsx` (row and sheet). Each route is wrapped in `withLanguage`, which mounts the screen again on a change; Settings is not, so typed sign-in text stays.
- `expo-localization` needs no config plugin here, so `app.json` is unchanged.
- The running rest now stores the exercise id and set number. A rest saved by an older version is still read.
- Sync and sign-in errors are stored as codes or error objects and worded when shown.
- Shorter wording than a direct translation where 360 px or the grammar needed it: the resume button on Home leaves out the workout name in Polish and Russian ("Wróć do treningu", "Продолжить"), and "Nach." / "Накл." head the incline column. The rest bar buttons are slightly narrower in all languages, as in the mock.
- Not verified on a phone: Android notifications, their buttons and channel names (covered by tests with a mock only).

## Reserved IDs
Build record: D46. Next free: D47.

## Open questions
None.
