/** Opens the app's store once and shares it. */
import * as Crypto from 'expo-crypto';

import { openExpoDriver } from './expo-driver';
import { Store } from './store';

export { Store } from './store';
export type { SyncedRow, TableName } from './store';

export interface OpenedStore {
  store: Store;
  schemaVersion: number;
}

let opening: Promise<OpenedStore> | null = null;

/** Key of the settings row written on the first start; used to check that data survives a restart. */
export const FIRST_START_KEY = 'first_start_at';

export function openStore(): Promise<OpenedStore> {
  if (!opening) {
    opening = (async () => {
      const driver = await openExpoDriver();
      const store = new Store(driver, { newId: () => Crypto.randomUUID(), now: () => new Date() });
      const schemaVersion = await store.open();
      if ((await store.getSetting(FIRST_START_KEY)) === null) {
        await store.setSetting(FIRST_START_KEY, new Date().toISOString());
      }
      return { store, schemaVersion };
    })();
    opening.catch(() => {
      opening = null;
    });
  }
  return opening;
}
