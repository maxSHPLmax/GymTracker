/**
 * The app's language (U13, D45): English, Polish or Russian. This module holds the current
 * language and has no store or device code; language.ts reads the setting and the device.
 *
 * Components take their texts from useT(). Functions outside components use tr(), so every screen
 * is mounted again when the language changes (withLanguage), which also drops texts the React
 * Compiler has memoized.
 */
import { createElement, useSyncExternalStore, type ComponentType } from 'react';

import { en, type Dict } from './en';
import { BUILT_IN_NAMES } from './exercises';
import { pl } from './pl';
import { ru } from './ru';

export type { Dict } from './en';

export const LANGS = ['en', 'pl', 'ru'] as const;
export type Lang = (typeof LANGS)[number];

const DICTS: Record<Lang, Dict> = { en, pl, ru };

let current: Lang = 'en';
const listeners = new Set<() => void>();

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang): void {
  if (typeof document !== 'undefined' && document.documentElement) document.documentElement.lang = lang;
  if (lang === current) return;
  current = lang;
  for (const l of [...listeners]) l();
}

export function onLangChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The texts of the current language. */
export function tr(): Dict {
  return DICTS[current];
}

export function useLang(): Lang {
  return useSyncExternalStore(onLangChange, getLang, getLang);
}

export function useT(): Dict {
  return DICTS[useLang()];
}

/** Mounts a screen again when the language changes. */
export function withLanguage<P extends object>(Screen: ComponentType<P>): ComponentType<P> {
  return function LanguageScreen(props: P) {
    const lang = useLang();
    return createElement(Screen, { ...props, key: lang });
  };
}

// ---------- names, numbers, search ----------

/** The shown name: built-in exercises in the current language, own exercises as typed. */
export function exerciseName(e: { id: string; name: string }): string {
  return BUILT_IN_NAMES[e.id]?.[current] ?? e.name;
}

/** "72.5" with the decimal mark of the language: "72,5" in Polish and Russian. */
export function decimal(text: string): string {
  return text.replace('.', tr().decimal);
}

/** Muscle group as stored ("Chest") in the current language. */
export function groupName(group: string | null | undefined): string | null {
  if (!group) return null;
  const names: Record<string, string> = tr().groups;
  return names[group] ?? group;
}

/**
 * Text for searching: small letters without accents, ł as l and ё as е, so "cwiczenia" finds
 * "Ćwiczenia". SQLite ignores case for English letters only, hence here.
 */
export function fold(text: string): string {
  return text.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
}

/** The shown or the English name contains the text; empty text matches all. */
export function matchesExercise(e: { id: string; name: string }, text: string): boolean {
  const q = fold(text);
  return !q || fold(exerciseName(e)).includes(q) || fold(e.name).includes(q);
}

/** A to Z by the shown name, in the order of the current language. */
export function compareExercises(a: { id: string; name: string }, b: { id: string; name: string }): number {
  return exerciseName(a).localeCompare(exerciseName(b), current) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
