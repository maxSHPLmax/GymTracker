/**
 * The language setting (U13, D45): "auto" (the device's language, the default), "en", "pl" or
 * "ru". It syncs like the rest settings; "auto" syncs as "auto", so each device follows itself.
 */
import { getLocales } from 'expo-localization';

import type { Store } from '@/store/store';

import { LANGS, setLang, type Lang } from './index';

export const LANGUAGE_KEY = 'language';
export type LanguageChoice = 'auto' | Lang;

/** Language names in their own language, the same in every translation. */
export const LANGUAGE_NAMES: Record<Lang, string> = { en: 'English', pl: 'Polski', ru: 'Русский' };

function isLang(value: unknown): value is Lang {
  return (LANGS as readonly unknown[]).includes(value);
}

/** The first of the three in the device's or browser's language list, else English. */
export function deviceLang(): Lang {
  try {
    return getLocales().map((l) => l.languageCode).find(isLang) ?? 'en';
  } catch {
    return 'en';
  }
}

export async function getLanguageChoice(store: Store): Promise<LanguageChoice> {
  const value = await store.getSetting(LANGUAGE_KEY);
  return isLang(value) ? value : 'auto';
}

/** Applies the stored choice: at start, after a sync and when the app returns to the foreground. */
export async function applyLanguage(store: Store): Promise<void> {
  const choice = await getLanguageChoice(store);
  setLang(choice === 'auto' ? deviceLang() : choice);
}

/** Saves the choice and applies it at once. The caller tells the store's listeners (notifyChange). */
export async function setLanguageChoice(store: Store, choice: LanguageChoice): Promise<void> {
  await store.setSetting(LANGUAGE_KEY, choice);
  await applyLanguage(store);
}
