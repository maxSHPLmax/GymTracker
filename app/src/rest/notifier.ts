/** Web: no notifications in U2 (D26); the countdown, sound and vibration work while the tab is open. */
import type { Store } from '@/store/store';

import type { RestNotifier } from './service';

export const platformNotifier: RestNotifier | null = null;

export function installRestNotifications(_store: Store, _onOpenWorkout: (workoutId: string) => void): () => void {
  return () => {};
}
