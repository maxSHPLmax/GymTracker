/**
 * @jest-environment node
 */
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { LATEST_VERSION, MIGRATIONS, Migration, NewerSchemaError, migrate, schemaVersion } from '../migrations';
import { Store, SyncedRow, TABLES } from '../store';
import { openNodeDriver } from '../__testutils__/node-driver';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function deps(start = Date.UTC(2026, 0, 5, 10, 0, 0)) {
  let t = start;
  return {
    newId: () => randomUUID(),
    now: () => new Date((t += 1000)),
  };
}

async function tableNames(db: ReturnType<typeof openNodeDriver>) {
  const rows = await db.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
  );
  return rows.map((r) => r.name);
}

describe('migrations', () => {
  test('run on an empty database and create the five tables', async () => {
    const db = openNodeDriver();
    expect(await schemaVersion(db)).toBe(0);
    expect(await migrate(db)).toBe(LATEST_VERSION);
    expect(await tableNames(db)).toEqual([...TABLES].sort());
    for (const t of TABLES) {
      const cols = (await db.all<{ name: string }>(`PRAGMA table_info("${t}")`)).map((c) => c.name);
      expect(cols).toEqual(expect.arrayContaining(['id', 'created_at', 'updated_at', 'deleted_at']));
    }
  });

  test('run again without changes', async () => {
    const db = openNodeDriver();
    await migrate(db);
    expect(await migrate(db)).toBe(LATEST_VERSION);
  });

  test('upgrade every earlier schema version to the newest', async () => {
    for (let from = 0; from < LATEST_VERSION; from++) {
      const db = openNodeDriver();
      expect(await migrate(db, MIGRATIONS, from)).toBe(from);
      expect(await migrate(db)).toBe(LATEST_VERSION);
      expect(await tableNames(db)).toEqual([...TABLES].sort());
    }
  });

  test('upgrade keeps existing rows (previous version to next, synthetic step)', async () => {
    const next: Migration = {
      version: LATEST_VERSION + 1,
      name: 'test only: add a column',
      sql: 'ALTER TABLE exercise ADD COLUMN test_note TEXT;',
    };
    const db = openNodeDriver();
    const store = new Store(db, deps());
    await store.open();
    const row = await store.insert('exercise', { name: 'Bench press (synthetic)' });
    expect(await migrate(db, [...MIGRATIONS, next])).toBe(LATEST_VERSION + 1);
    const after = await db.first<{ name: string; test_note: string | null }>(
      'SELECT name, test_note FROM exercise WHERE id = ?',
      [row.id],
    );
    expect(after).toEqual({ name: 'Bench press (synthetic)', test_note: null });
  });

  test('a failing migration leaves the previous version', async () => {
    const broken: Migration = { version: LATEST_VERSION + 1, name: 'broken', sql: 'CREATE TABLE exercise (x);' };
    const db = openNodeDriver();
    await migrate(db);
    await expect(migrate(db, [...MIGRATIONS, broken])).rejects.toThrow();
    expect(await schemaVersion(db)).toBe(LATEST_VERSION);
  });

  test('refuse a database from a newer app', async () => {
    const db = openNodeDriver();
    await db.exec(`PRAGMA user_version = ${LATEST_VERSION + 1}`);
    await expect(migrate(db)).rejects.toBeInstanceOf(NewerSchemaError);
  });
});

describe('store', () => {
  test('insert gives a UUID, updated_at and an empty deleted_at', async () => {
    const store = new Store(openNodeDriver(), deps());
    await store.open();
    const w = await store.insert<SyncedRow & { started_at: string }>('workout', {
      started_at: '2026-01-05T10:00:00.000Z',
    });
    expect(w.id).toMatch(UUID);
    expect(w.updated_at).toBe(w.created_at);
    expect(w.deleted_at).toBeNull();
  });

  test('update moves updated_at; soft delete hides the row but keeps it', async () => {
    const store = new Store(openNodeDriver(), deps());
    await store.open();
    const e = await store.insert('exercise', { name: 'Squat (synthetic)' });
    expect(await store.update('exercise', e.id, { name: 'Back squat (synthetic)' })).toBe(true);
    const changed = await store.get<SyncedRow & { name: string }>('exercise', e.id);
    expect(changed?.name).toBe('Back squat (synthetic)');
    expect(changed!.updated_at > e.updated_at).toBe(true);

    expect(await store.softDelete('exercise', e.id)).toBe(true);
    expect(await store.get('exercise', e.id)).toBeNull();
    expect((await store.list('exercise')).map((r) => r.id)).not.toContain(e.id);
    const kept = await store.get('exercise', e.id, true);
    expect(kept?.deleted_at).not.toBeNull();
    expect(await store.update('exercise', e.id, { name: 'x' })).toBe(false);
  });

  test('a row in "set" links through workout_exercise', async () => {
    const store = new Store(openNodeDriver(), deps());
    await store.open();
    const w = await store.insert('workout', { started_at: '2026-01-05T10:00:00.000Z' });
    const e = await store.insert('exercise', { name: 'Pull-up (synthetic)', kind: 'reps' });
    const we = await store.insert('workout_exercise', { workout_id: w.id, exercise_id: e.id, position: 1 });
    const s = await store.insert('set', { workout_exercise_id: we.id, position: 1, reps: 8, done: 1 });
    expect((await store.list('set')).map((r) => r.id)).toEqual([s.id]);
  });

  test('rejects unknown columns and tables', async () => {
    const store = new Store(openNodeDriver(), deps());
    await store.open();
    await expect(store.insert('exercise', { 'name; DROP TABLE x': 'a' })).rejects.toThrow('Column not allowed');
    await expect(store.insert('exercise', { id: 'mine' })).rejects.toThrow('Column not allowed');
    await expect(store.list('nope' as never)).rejects.toThrow('Unknown table');
  });

  test('settings: set, change, read', async () => {
    const store = new Store(openNodeDriver(), deps());
    await store.open();
    expect(await store.getSetting('rest_seconds')).toBeNull();
    await store.setSetting('rest_seconds', '90');
    await store.setSetting('rest_seconds', '120');
    expect(await store.getSetting('rest_seconds')).toBe('120');
    expect((await store.list('settings')).length).toBe(1);
  });

  test('a row survives closing and reopening the database file', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gt-store-'));
    const file = path.join(dir, 'test.db');
    try {
      const db1 = openNodeDriver(file);
      const s1 = new Store(db1, deps());
      await s1.open();
      const row = await s1.insert('exercise', { name: 'Deadlift (synthetic)' });
      db1.close();

      const db2 = openNodeDriver(file);
      const s2 = new Store(db2, deps());
      expect(await s2.open()).toBe(LATEST_VERSION);
      const again = await s2.get('exercise', row.id);
      expect(again).toEqual(row);
      db2.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
