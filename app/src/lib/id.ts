import * as Crypto from 'expo-crypto';

/** A new UUID v4 for a row id. */
export function newId(): string {
  return Crypto.randomUUID();
}
