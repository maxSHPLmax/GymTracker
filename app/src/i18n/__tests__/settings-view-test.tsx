/** U13 (D45): the Settings screen, the language sheet, and screens changing language at once. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { randomUUID } from 'node:crypto';
import type { ReactNode } from 'react';

import { openNodeDriver } from '@/store/__testutils__/node-driver';
import { StoreContext } from '@/store/context';
import { Store } from '@/store/store';
import { AccountView } from '@/sync/account-view';
import { HomeView } from '@/workout/home-view';

import { setLang, withLanguage } from '../index';
import { getLanguageChoice } from '../language';

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pl' }] }));

async function setUp() {
  const store = new Store(openNodeDriver(), { newId: () => randomUUID(), now: () => new Date() });
  await store.open();
  const wrapper = ({ children }: { children: ReactNode }) => <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
  return { store, wrapper };
}

beforeEach(() => setLang('en'));
afterAll(() => setLang('en'));

test('signed out: language on top, account below; a choice applies at once and keeps typed text', async () => {
  const { store, wrapper } = await setUp();
  await render(<AccountView onBack={jest.fn()} />, { wrapper });
  expect(await screen.findByText('Settings')).toBeTruthy();
  expect(screen.getByText('Account and sync')).toBeTruthy();
  const user = await screen.findByLabelText('User name');
  await fireEvent.changeText(user, 'tester');

  await fireEvent.press(await screen.findByLabelText('Language: Device language'));
  expect(await screen.findByText('Now: Polish')).toBeTruthy();
  expect(screen.getByLabelText('Device language')).toBeChecked();

  await fireEvent.press(screen.getByLabelText('Русский'));
  expect(await screen.findByText('Настройки')).toBeTruthy();
  await waitFor(async () => expect(await getLanguageChoice(store)).toBe('ru'));
  await waitFor(() => expect(screen.getByLabelText('Русский')).toBeChecked());
  expect(screen.getByLabelText('Имя пользователя').props.value).toBe('tester');

  await fireEvent.press(screen.getByLabelText('Язык устройства'));
  expect(await screen.findByText('Ustawienia')).toBeTruthy();
});

test('an open screen changes to the new language', async () => {
  const { wrapper } = await setUp();
  const Home = withLanguage(HomeView);
  await render(<Home onOpenWorkout={jest.fn()} />, { wrapper });
  expect(await screen.findByText('This week')).toBeTruthy();
  await waitFor(() => setLang('ru'));
  expect(await screen.findByText('Эта неделя')).toBeTruthy();
  expect(screen.queryByText('This week')).toBeNull();
});
