/**
 * @jest-environment node
 */
import { randomUUID } from 'node:crypto';

import { addPlanExercise, ensurePlanDay, loadPlanDay } from '@/plan/plan';
import { openNodeDriver } from '@/store/__testutils__/node-driver';
import { Store } from '@/store/store';
import { getRestSwitches, getWarmUpRest, setRestSwitch, setWarmUpRest } from '@/rest/rest';
import {
  addExercise,
  deleteWorkout,
  finishWorkout,
  getWeeklyGoal,
  liveSets,
  loadWorkout,
  recentVisits,
  renameWorkout,
  searchExercises,
  setWeeklyGoal,
  startWorkout,
  updateSet,
} from '@/workout/workouts';

import { AuthExpiredError, OfflineError, pendingCount, syncOnce, type Change, type SyncApi } from '../engine';
import { getSyncStatus, setTransport, signIn, signOut, syncNow } from '../service';
import { normalizeServer, serverFromPage } from '../http';

/** The server's rules (server/gymtracker/sync.py) in memory. */
class FakeServer {
  rows = new Map<string, { table: string; row: Change['row']; seq: number }>();
  seq = 0;
  offline = false;
  failPushAfter = Infinity;
  pushes = 0;

  api(): SyncApi {
    return {
      push: async (changes) => {
        if (this.offline || this.pushes++ >= this.failPushAfter) throw new OfflineError();
        let accepted = 0;
        for (const { table, row } of changes) {
          const key = `${table}|${table === 'settings' ? `key:${row.key}` : row.id}`;
          const stored = this.rows.get(key);
          if (stored && !(row.updated_at > stored.row.updated_at)) continue;
          this.rows.set(key, { table, row: JSON.parse(JSON.stringify(row)), seq: ++this.seq });
          accepted++;
        }
        return { accepted, rejected: [] };
      },
      pull: async (cursor, limit) => {
        if (this.offline) throw new OfflineError();
        const after = [...this.rows.values()].filter((r) => r.seq > cursor).sort((a, b) => a.seq - b.seq);
        const page = after.slice(0, limit);
        return {
          changes: page.map((r) => ({ table: r.table, row: JSON.parse(JSON.stringify(r.row)) }) as Change),
          cursor: page.length ? page[page.length - 1].seq : cursor,
          more: after.length > limit,
        };
      },
    };
  }
}

/** A device: its own store and its own clock (minutes from a fixed start). */
async function device(minute = 0) {
  let t = new Date(2026, 11, 3, 18, 0, 0).getTime() + minute * 60000;
  // The clock moves on by 1 ms at every reading, like a real one.
  const store = new Store(openNodeDriver(), { newId: () => randomUUID(), now: () => new Date(t++) });
  await store.open();
  return {
    store,
    tick: (minutes = 1) => {
      t += minutes * 60000;
    },
  };
}

async function exerciseId(store: Store, name: string) {
  return (await searchExercises(store, name)).find((e) => e.name === name)!.id;
}

async function logWorkout(store: Store, name: string, kg: number) {
  const w = await startWorkout(store);
  await renameWorkout(store, w.id, name);
  const item = await addExercise(store, w.id, await exerciseId(store, 'Squat'));
  const [s] = await liveSets(store, item.id);
  await updateSet(store, s.id, { weight_kg: kg, reps: 5, done: true });
  await finishWorkout(store, w.id);
  return w.id;
}

async function snapshot(store: Store) {
  const out: Record<string, unknown[]> = {};
  for (const t of ['workout', 'workout_exercise', 'set', 'plan_day', 'plan_exercise', 'plan_set'] as const) {
    out[t] = (await store.list(t, true)).map((r) => JSON.stringify(r));
  }
  return out;
}

describe('two devices', () => {
  test('a workout logged on one appears on the other; offline edits on both converge, newer edit wins', async () => {
    const server = new FakeServer();
    const phone = await device();
    const web = await device();

    const id = await logWorkout(phone.store, 'Legs', 100);
    await syncOnce(phone.store, server.api());
    await syncOnce(web.store, server.api());
    expect((await recentVisits(web.store)).map((v) => v.name)).toEqual(['Legs']);

    // Offline: both rename the same visit, the web later; each logs one more workout.
    phone.tick(5);
    web.tick(10);
    await renameWorkout(phone.store, id, 'Legs (phone)');
    await renameWorkout(web.store, id, 'Legs (web)');
    phone.tick();
    web.tick();
    await logWorkout(phone.store, 'Phone day', 80);
    await logWorkout(web.store, 'Web day', 60);

    await syncOnce(phone.store, server.api());
    await syncOnce(web.store, server.api());
    await syncOnce(phone.store, server.api());

    expect(await snapshot(phone.store)).toEqual(await snapshot(web.store));
    expect((await loadWorkout(phone.store, id))!.workout.name).toBe('Legs (web)');
    expect((await recentVisits(phone.store)).map((v) => v.name).sort()).toEqual(['Legs (web)', 'Phone day', 'Web day']);
    expect(await pendingCount(web.store)).toBe(0);
  });

  test('U9: a cardio set and an own cardio exercise reach the other device with distance, speed and level', async () => {
    const server = new FakeServer();
    const a = await device();
    const b = await device();
    const w = await startWorkout(a.store);
    await addExercise(a.store, w.id, await exerciseId(a.store, 'Running (treadmill)'));
    const set = (await loadWorkout(a.store, w.id))!.exercises[0].sets[0];
    await updateSet(a.store, set.id, { duration_s: 1800, distance_m: 5200, speed_kmh: 10.4, level: 1, done: true });
    await finishWorkout(a.store, w.id);
    const own = await a.store.insert('exercise', { name: 'Cross trainer', muscle_group: 'Cardio', equipment: 'elliptical', kind: 'cardio', is_custom: 1 });

    await syncOnce(a.store, server.api());
    await syncOnce(b.store, server.api());

    const there = (await loadWorkout(b.store, w.id))!.exercises[0];
    expect(there.exercise.name).toBe('Running (treadmill)');
    expect(there.sets[0]).toMatchObject({ duration_s: 1800, distance_m: 5200, speed_kmh: 10.4, level: 1, done: 1 });
    expect(await b.store.get('exercise', own.id)).toMatchObject({ kind: 'cardio', equipment: 'elliptical' });
  });

  test('a deleted visit disappears on the other device; a later edit elsewhere brings a row back', async () => {
    const server = new FakeServer();
    const a = await device();
    const b = await device();
    const id = await logWorkout(a.store, 'Upper', 70);
    await syncOnce(a.store, server.api());
    await syncOnce(b.store, server.api());

    a.tick(2);
    await deleteWorkout(a.store, id);
    await syncOnce(a.store, server.api());
    await syncOnce(b.store, server.api());
    expect(await recentVisits(b.store)).toHaveLength(0);

    // b brings it back later: a row edited after the delete wins.
    b.tick(5);
    await b.store.putRemote('workout', { ...(await b.store.get('workout', id, true))!, deleted_at: null, updated_at: b.store.now().toISOString() });
    await syncOnce(b.store, server.api());
    await syncOnce(a.store, server.api());
    expect((await a.store.get('workout', id))?.deleted_at ?? null).toBeNull();
  });

  test('an interrupted push is sent again; nothing is lost and nothing doubles', async () => {
    const server = new FakeServer();
    const a = await device();
    for (let i = 0; i < 60; i++) await logWorkout(a.store, `W${i}`, 50 + i);
    const before = await pendingCount(a.store);
    expect(before).toBeGreaterThan(200); // built-in exercises + 3 workouts: more than one batch

    server.failPushAfter = 1;
    await expect(syncOnce(a.store, server.api())).rejects.toThrow(OfflineError);
    expect(await pendingCount(a.store)).toBe(before);
    server.failPushAfter = Infinity;
    await syncOnce(a.store, server.api());
    expect(await pendingCount(a.store)).toBe(0);

    const b = await device();
    await syncOnce(b.store, server.api());
    expect(await recentVisits(b.store, 100)).toHaveLength(60);
    expect(await b.store.select('SELECT id FROM "set"')).toHaveLength(60);
  });

  test('two devices planned the same weekday: the newer plan day stays, the older goes with its exercises', async () => {
    const server = new FakeServer();
    const a = await device();
    const b = await device();
    await ensurePlanDay(a.store, 2);
    await addPlanExercise(a.store, 2, await exerciseId(a.store, 'Squat'));
    b.tick(3);
    await ensurePlanDay(b.store, 2);
    await addPlanExercise(b.store, 2, await exerciseId(b.store, 'Bench press'));

    await syncOnce(a.store, server.api());
    await syncOnce(b.store, server.api());
    await syncOnce(a.store, server.api());

    for (const d of [a, b]) {
      const day = await loadPlanDay(d.store, 2);
      expect(day.exercises.map((e) => e.exercise.name)).toEqual(['Bench press']);
      const live = await d.store.select('SELECT id FROM plan_day WHERE weekday = 2 AND deleted_at IS NULL');
      expect(live).toHaveLength(1);
    }
  });

  test('settings match by key, the newer value wins; device-only settings stay', async () => {
    const server = new FakeServer();
    const a = await device();
    const b = await device();
    await setRestSwitch(a.store, 'sound', false);
    b.tick(2);
    await setRestSwitch(b.store, 'sound', true);
    await setRestSwitch(b.store, 'vibrate', false);
    await a.store.setSetting('first_start_at', 'device-a');
    await setWarmUpRest(a.store, 30);
    await setWeeklyGoal(a.store, 4);

    await syncOnce(a.store, server.api());
    await syncOnce(b.store, server.api());
    await syncOnce(a.store, server.api());

    expect(await getRestSwitches(a.store)).toEqual({ sound: true, vibrate: false });
    expect(await b.store.getSetting('first_start_at')).toBeNull();
    expect(await getWarmUpRest(b.store)).toBe(30);
    expect(await getWeeklyGoal(b.store)).toBe(4);
    expect([...server.rows.keys()].filter((k) => k.startsWith('settings|')).sort()).toEqual([
      'settings|key:rest_sound',
      'settings|key:rest_vibrate',
      'settings|key:rest_warmup_s',
      'settings|key:weekly_goal',
    ]);
  });
});

describe('account and errors', () => {
  afterEach(() => setTransport(null));

  function transport(server: FakeServer, password = 'right-password') {
    let token: string | null = null;
    let valid = true;
    return {
      expire: () => {
        valid = false;
      },
      t: {
        api: () => {
          const api = server.api();
          return {
            push: async (c: Change[]) => {
              if (!valid) throw new AuthExpiredError();
              return api.push(c);
            },
            pull: async (c: number, l: number) => {
              if (!valid) throw new AuthExpiredError();
              return api.pull(c, l);
            },
          };
        },
        signIn: async (_s: string, _u: string, p: string) => {
          if (p !== password) throw new Error('Wrong user name or password.');
          valid = true;
          return 'synthetic-token';
        },
        signOut: async () => {},
        readToken: async () => token,
        writeToken: async (v: string | null) => {
          token = v;
        },
      },
    };
  }

  test('first sign-in merges both sides; offline keeps data and counts what waits; expiry and sign out keep data', async () => {
    const server = new FakeServer();
    const other = await device();
    await logWorkout(other.store, 'From the web', 60);
    await syncOnce(other.store, server.api());

    const phone = await device(1);
    await logWorkout(phone.store, 'From the phone', 90);
    const tp = transport(server);
    setTransport(tp.t);

    await expect(signIn(phone.store, 'pi.example.test:8446', 'synthetic-user', 'wrong')).rejects.toThrow('Wrong user name or password.');
    await signIn(phone.store, 'pi.example.test:8446', 'synthetic-user', 'right-password');
    expect(await phone.store.getSetting('sync_server')).toBe('https://pi.example.test:8446');
    expect((await recentVisits(phone.store)).map((v) => v.name).sort()).toEqual(['From the phone', 'From the web']);
    expect(getSyncStatus().state).toBe('idle');

    server.offline = true;
    phone.tick();
    await logWorkout(phone.store, 'In the gym', 95);
    await syncNow(phone.store);
    expect(getSyncStatus().state).toBe('offline');
    expect(getSyncStatus().pending).toBeGreaterThan(0);
    expect(await recentVisits(phone.store)).toHaveLength(3);

    server.offline = false;
    tp.expire();
    await syncNow(phone.store);
    expect(getSyncStatus().state).toBe('expired');
    expect(await recentVisits(phone.store)).toHaveLength(3);

    await signIn(phone.store, 'pi.example.test:8446', 'synthetic-user', 'right-password');
    await signOut(phone.store);
    expect(getSyncStatus().state).toBe('signedOut');
    expect(await recentVisits(phone.store)).toHaveLength(3);
    await syncOnce(other.store, server.api());
    expect(await recentVisits(other.store)).toHaveLength(3);
  });
});

describe('web served by the sync server (U7)', () => {
  test('the page origin is the server address on web; nothing else counts', () => {
    expect(serverFromPage('https://pi.example.test:8447')).toBe('https://pi.example.test:8447');
    expect(serverFromPage('http://localhost:8081')).toBe('http://localhost:8081');
    expect(serverFromPage('file://')).toBe('');
    expect(serverFromPage('null')).toBe('');
    expect(serverFromPage(undefined)).toBe('');
    expect(normalizeServer(serverFromPage('https://pi.example.test:8447'))).toBe('https://pi.example.test:8447');
  });
});
