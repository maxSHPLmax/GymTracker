import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { migrate, getSchemaVersion } from '../src/db/migrate';
import { latestVersion } from '../src/db/migrations';
import { upsert, softDelete, list, get, changedSince, SYNCED_TABLES } from '../src/db/repo';
import { nodeDb } from './nodeDb';

const ID = '3f1c9d2e-7a40-4c1b-9a55-0d6f1b2c3e4a';

describe('migrations', () => {
  it('create the schema on an empty database', async () => {
    const db = nodeDb();
    expect(await getSchemaVersion(db)).toBe(0);
    expect(await migrate(db)).toBe(latestVersion);
    const tables = (await db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type='table'")).map((t) => t.name);
    for (const t of [...SYNCED_TABLES, 'settings']) expect(tables).toContain(t);
  });

  it('are idempotent', async () => {
    const db = nodeDb();
    await migrate(db);
    expect(await migrate(db)).toBe(latestVersion);
  });

  it('upgrade a database that is one version behind and keep its data', async () => {
    const db = nodeDb();
    await migrate(db);
    await upsert(db, 'exercise', { id: ID, name: 'Squat' });
    // Pretend the stored database is at the previous version: later migrations must still run safely.
    await db.exec(`PRAGMA user_version = ${latestVersion - 1}`);
    if (latestVersion === 1) {
      await db.exec('DROP TABLE settings; DROP TABLE workout_set; DROP TABLE workout_exercise; DROP TABLE workout; DROP TABLE exercise; PRAGMA user_version = 0');
      expect(await migrate(db)).toBe(latestVersion);
      expect(await list(db, 'exercise')).toHaveLength(0);
    } else {
      expect(await migrate(db)).toBe(latestVersion);
      expect(await list(db, 'exercise')).toHaveLength(1);
    }
  });

  it('refuse a database from a newer app', async () => {
    const db = nodeDb();
    await db.exec(`PRAGMA user_version = ${latestVersion + 1}`);
    await expect(migrate(db)).rejects.toThrow(/newer than this app/);
  });

  it('roll back a failed migration and keep the old version', async () => {
    const db = nodeDb();
    await db.exec('BEGIN');
    await db.exec('CREATE TABLE exercise (id TEXT)'); // clashes with migration 1
    await db.exec('COMMIT');
    await expect(migrate(db)).rejects.toThrow();
    expect(await getSchemaVersion(db)).toBe(0);
  });
});

describe('rows', () => {
  it('get a UUID id, updated_at and deleted_at, and survive a restart', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'gymtracker-'));
    const file = join(dir, 'test.db');
    try {
      const first = nodeDb(file);
      await migrate(first);
      await upsert(first, 'exercise', { id: ID, name: 'Bench press', muscle_group: 'chest' }, '2026-12-03T07:00:00.000Z');
      first.close();

      const second = nodeDb(file); // a new connection, like an app restart
      await migrate(second);
      const row = await get(second, 'exercise', ID);
      expect(row?.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
      expect(row?.name).toBe('Bench press');
      expect(row?.updated_at).toBe('2026-12-03T07:00:00.000Z');
      expect(row?.deleted_at).toBeNull();
      second.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('keep created_at and move updated_at on update', async () => {
    const db = nodeDb();
    await migrate(db);
    await upsert(db, 'exercise', { id: ID, name: 'Row' }, '2026-12-03T07:00:00.000Z');
    await upsert(db, 'exercise', { id: ID, name: 'Barbell row' }, '2026-12-03T08:00:00.000Z');
    const row = await get(db, 'exercise', ID);
    expect(row?.created_at).toBe('2026-12-03T07:00:00.000Z');
    expect(row?.updated_at).toBe('2026-12-03T08:00:00.000Z');
    expect(row?.name).toBe('Barbell row');
  });

  it('soft delete: hidden from lists, kept for sync', async () => {
    const db = nodeDb();
    await migrate(db);
    await upsert(db, 'exercise', { id: ID, name: 'Dips' }, '2026-12-03T07:00:00.000Z');
    await softDelete(db, 'exercise', ID, '2026-12-03T09:00:00.000Z');
    expect(await list(db, 'exercise')).toHaveLength(0);
    const changed = await changedSince(db, 'exercise', '2026-12-03T08:00:00.000Z');
    expect(changed).toHaveLength(1);
    expect(changed[0].deleted_at).toBe('2026-12-03T09:00:00.000Z');
  });

  it('reject an unknown table, a bad column and a missing id', async () => {
    const db = nodeDb();
    await migrate(db);
    // @ts-expect-error not a synced table
    await expect(upsert(db, 'settings', { id: ID })).rejects.toThrow(/Unknown table/);
    await expect(upsert(db, 'exercise', { id: ID, 'name; DROP TABLE exercise': 'x' })).rejects.toThrow(/Bad column/);
    await expect(upsert(db, 'exercise', { name: 'x' })).rejects.toThrow(/id/);
  });

  it('every synced table has id, updated_at and deleted_at', async () => {
    const db = nodeDb();
    await migrate(db);
    for (const t of SYNCED_TABLES) {
      const cols = (await db.all<{ name: string }>(`PRAGMA table_info(${t})`)).map((c) => c.name);
      expect(cols).toEqual(expect.arrayContaining(['id', 'updated_at', 'deleted_at']));
    }
  });
});
