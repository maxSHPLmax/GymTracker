/**
 * U13 (D45): choice and fallback, plural forms, names of the built-in exercises, formats, search and
 * sorting, sync of the setting, and the rest timer's texts.
 * @jest-environment node
 */
import { getLocales } from 'expo-localization';
import { randomUUID } from 'node:crypto';

import { initials, listExercises } from '@/library/library';
import { formatWeight, parseWeight } from '@/workout/format';
import { loadRestState, nextOpenSet, restNames, type RestState } from '@/rest/rest';
import { beginRest, relabelRest, setRestNotifier } from '@/rest/service';
import { openNodeDriver } from '@/store/__testutils__/node-driver';
import { Store } from '@/store/store';
import { OfflineError, SYNCED_SETTINGS } from '@/sync/engine';
import { errorText, messageText } from '@/sync/service';
import { ServerAnswerError, SignInError } from '@/sync/http';
import { addExercise, loadWorkout, searchExercises, startWorkout } from '@/workout/workouts';

import { en } from '../en';
import { BUILT_IN_NAMES } from '../exercises';
import { LANGS, compareExercises, exerciseName, getLang, matchesExercise, onLangChange, setLang, tr } from '../index';
import { applyLanguage, deviceLang, getLanguageChoice, setLanguageChoice } from '../language';
import { pl } from '../pl';
import { ru } from '../ru';

// Hoisted above the imports by babel-jest.
jest.mock('expo-localization', () => ({ getLocales: jest.fn(() => [{ languageCode: 'en' }]) }));

const device = (...codes: (string | null)[]) => (getLocales as jest.Mock).mockReturnValue(codes.map((languageCode) => ({ languageCode })));

async function newStore() {
  const store = new Store(openNodeDriver(), { newId: () => randomUUID(), now: () => new Date() });
  await store.open();
  return store;
}

beforeEach(() => {
  device('en');
  setLang('en');
});
afterAll(() => setLang('en'));

describe('choice', () => {
  test('follows the device: the first of the three in its list, else English', () => {
    device('pl', 'en');
    expect(deviceLang()).toBe('pl');
    device('de', 'ru', 'en');
    expect(deviceLang()).toBe('ru');
    device('de', null);
    expect(deviceLang()).toBe('en');
    (getLocales as jest.Mock).mockImplementationOnce(() => {
      throw new Error('no locales');
    });
    expect(deviceLang()).toBe('en');
  });

  test('a chosen language wins over the device; "auto" and a bad value follow it; listeners hear changes only', async () => {
    const store = await newStore();
    const heard = jest.fn();
    const off = onLangChange(heard);
    device('pl');
    await applyLanguage(store);
    expect(getLang()).toBe('pl');
    await setLanguageChoice(store, 'ru');
    expect([getLang(), await getLanguageChoice(store)]).toEqual(['ru', 'ru']);
    await applyLanguage(store);
    expect(heard).toHaveBeenCalledTimes(2);
    await setLanguageChoice(store, 'auto');
    expect(getLang()).toBe('pl');
    await store.setSetting('language', 'xx');
    expect(await getLanguageChoice(store)).toBe('auto');
    off();
  });

  test('the setting syncs', () => {
    expect(SYNCED_SETTINGS).toContain('language');
  });
});

describe('texts', () => {
  test('plural forms', () => {
    const forms = (d: typeof en) => [0, 1, 2, 5, 11, 12, 21, 22, 25, 112].map((n) => d.nSets(n));
    expect(forms(en)).toEqual(['0 sets', '1 set', '2 sets', '5 sets', '11 sets', '12 sets', '21 sets', '22 sets', '25 sets', '112 sets']);
    expect(forms(pl)).toEqual(['0 serii', '1 seria', '2 serie', '5 serii', '11 serii', '12 serii', '21 serii', '22 serie', '25 serii', '112 serii']);
    expect(forms(ru)).toEqual([
      '0 подходов',
      '1 подход',
      '2 подхода',
      '5 подходов',
      '11 подходов',
      '12 подходов',
      '21 подход',
      '22 подхода',
      '25 подходов',
      '112 подходов',
    ]);
  });

  test('no text is empty in any language', () => {
    const empty: string[] = [];
    const walk = (value: unknown, path: string) => {
      if (typeof value === 'string' && !value) empty.push(path);
      else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) walk(v, `${path}.${k}`);
    };
    for (const lang of LANGS) {
      setLang(lang);
      walk(tr(), lang);
    }
    expect(empty).toEqual([]);
  });

  test('numbers use a decimal comma in Polish and Russian; both marks can be typed', () => {
    for (const lang of ['pl', 'ru'] as const) {
      setLang(lang);
      expect(formatWeight(72.5)).toBe('72,5');
      expect(parseWeight('72,5')).toBe(72.5);
      expect(parseWeight('72.5')).toBe(72.5);
    }
    setLang('en');
    expect(formatWeight(72.5)).toBe('72.5');
  });

  test('sync messages', () => {
    expect(errorText(pl, new SignInError())).toBe(pl.account.wrongSignIn);
    expect(errorText(ru, new ServerAnswerError(500))).toBe('Сервер ответил 500.');
    expect(errorText(ru, new ServerAnswerError(null))).toBe(ru.account.noSession);
    expect(messageText(pl, { kind: 'offline' })).toBe(pl.account.offline);
    expect(messageText(en, { kind: 'failed', error: new OfflineError() })).toContain(en.account.unreachable);
    expect(messageText(en, { kind: 'failed', error: new Error('disk full') })).toBe('Sync failed: disk full');
  });
});

describe('exercises', () => {
  test('every built-in exercise in the database has its three names; own names stay', async () => {
    const store = await newStore();
    const all = await searchExercises(store, '');
    expect(all).toHaveLength(40);
    for (const e of all) {
      expect(BUILT_IN_NAMES[e.id]?.en).toBe(e.name);
      expect(BUILT_IN_NAMES[e.id].pl && BUILT_IN_NAMES[e.id].ru).toBeTruthy();
    }
    setLang('ru');
    expect(exerciseName({ id: 'own', name: 'My press' })).toBe('My press');
  });

  test('search takes the shown or the English name, any capitals, with or without accents', async () => {
    const store = await newStore();
    const find = async (text: string) => (await listExercises(store, { text })).map((e) => e.name);
    setLang('pl');
    expect(await find('wyciskanie')).toContain('Bench press');
    expect(await find('BENCH')).toContain('Bench press');
    expect(await find('sciaganie draz')).toEqual(['Lat pulldown']);
    expect(await find('lawce')).toContain('Bench press');
    setLang('ru');
    expect(await find('жим')).toContain('Bench press');
    expect(await find('Жим')).toEqual(await find('жим'));
    expect(await find('лежа')).toContain('Bench press');
    expect(matchesExercise({ id: 'own', name: 'Ёлочка' }, 'елоч')).toBe(true);
  });

  test('lists are sorted by the shown name', async () => {
    const store = await newStore();
    for (const lang of LANGS) {
      setLang(lang);
      const list = await listExercises(store);
      const names = list.map(exerciseName);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, lang)));
    }
    setLang('pl');
    const own = ['Zakroki', 'Łydki', 'Mostek', 'Ławka', 'Lina'].map((name) => ({ id: name, name }));
    expect(own.sort(compareExercises).map((e) => e.name)).toEqual(['Lina', 'Ławka', 'Łydki', 'Mostek', 'Zakroki']);
  });
});

describe('rest timer', () => {
  test('a rest saved by an older version is read; its texts and the next set follow the language', async () => {
    const store = await newStore();
    const base = { workoutId: 'w', setId: 's', exerciseName: 'Own lift', startedAt: 1, endAt: Date.now() + 60000, totalMs: 60000, dismissed: false };
    await store.setSetting('rest_state', JSON.stringify({ ...base, setLabel: 'set 2' }));
    expect(await loadRestState(store)).toMatchObject({ setNo: 2, exerciseId: '' });
    setLang('ru');
    expect(restNames((await loadRestState(store))!)).toEqual({ name: 'Own lift', set: 'подход 2' });
    await store.setSetting('rest_state', JSON.stringify({ ...base, setLabel: 'warm-up' }));
    expect((await loadRestState(store))!.setNo).toBeNull();

    const w = await startWorkout(store);
    const squat = (await searchExercises(store, 'Squat')).find((e) => e.name === 'Squat')!;
    await addExercise(store, w.id, squat.id);
    const next = nextOpenSet((await loadWorkout(store, w.id))!, 'none')!;
    setLang('pl');
    expect(restNames(next)).toEqual({ name: 'Przysiad ze sztangą', set: pl.setNo(1) });
  });

  test('a running rest is announced again after a language change; no rest, no notification', async () => {
    const store = await newStore();
    const shown: string[] = [];
    const show = async (s: RestState) => {
      const n = restNames(s);
      shown.push(`${n.name}, ${n.set}`);
    };
    setRestNotifier({ prepare: async () => true, show, clear: async () => {} });
    await relabelRest(store);
    expect(shown).toEqual([]);
    const w = await startWorkout(store);
    const squat = (await searchExercises(store, 'Squat')).find((e) => e.name === 'Squat')!;
    await addExercise(store, w.id, squat.id);
    await beginRest(store, w.id, (await loadWorkout(store, w.id))!.exercises[0].sets[0].id);
    setLang('ru');
    await relabelRest(store);
    expect(shown).toEqual(['Squat, set 1', 'Приседания со штангой, подход 1']);
  });
});

test('the badge of a name with brackets has letters only', () => {
  expect(initials('Deska (plank)')).toBe('DP');
});
