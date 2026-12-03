/** Gives screens the opened store and a simple "data changed" signal. */
import { createContext, useContext, useEffect, useState } from 'react';

import type { Store } from './store';

export const StoreContext = createContext<Store | null>(null);

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore needs a StoreContext provider.');
  return store;
}

type Listener = () => void;
const listeners = new Set<Listener>();

/** Tell every mounted query that the data changed (after a write). */
export function notifyChange(): void {
  for (const l of [...listeners]) l();
}

/** U5: the sync listens for local writes. Returns the function that stops listening. */
export function onChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Runs a read against the store and runs it again after notifyChange() or when `key` changes
 * (pass the read's inputs as the key). Returns undefined until the first result arrives.
 */
export function useStoreQuery<T>(read: (store: Store) => Promise<T>, key = ''): T | undefined {
  const store = useStore();
  const [value, setValue] = useState<T | undefined>(undefined);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const l = () => setTick((n) => n + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);

  useEffect(() => {
    let live = true;
    read(store).then(
      (v) => live && setValue(v),
      (e) => console.warn('Store read failed', e),
    );
    return () => {
      live = false;
    };
    // `read` is a new function on every render; `key` stands for its inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, key, tick]);

  return value;
}
