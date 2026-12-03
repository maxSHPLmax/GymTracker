/** Web: the session token lives in the browser's storage of this site only (D30). Never logged. */
const KEY = 'gymtracker_token';

export async function readToken(): Promise<string | null> {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export async function writeToken(token: string | null): Promise<void> {
  if (typeof localStorage === 'undefined') return;
  if (token) localStorage.setItem(KEY, token);
  else localStorage.removeItem(KEY);
}
