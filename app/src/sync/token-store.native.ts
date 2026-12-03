/** Android: the session token lives in the platform's secure storage (D30). Never logged. */
import * as SecureStore from 'expo-secure-store';

const KEY = 'gymtracker_token';

export async function readToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(KEY);
  } catch {
    return null;
  }
}

export async function writeToken(token: string | null): Promise<void> {
  if (token) await SecureStore.setItemAsync(KEY, token);
  else await SecureStore.deleteItemAsync(KEY);
}
