/**
 * Android rest notifications (U2, screen C): a quiet "Resting · back at 14:36" notification with
 * +15 s and Skip, and an end alert scheduled at the absolute end time that rings and vibrates, also
 * with the screen off. Fixed identifiers, so a new rest replaces the old notifications.
 */
import * as Notifications from 'expo-notifications';
import { AndroidAudioContentType, AndroidAudioUsage, AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import { AppState } from 'react-native';

import { getLang, tr, type Lang } from '@/i18n';
import type { Store } from '@/store/store';

import { REST_END_VIBRATION, formatRestChip, restNames, type NextSet, type RestState, type RestSwitches } from './rest';
import { formatWeight } from '@/workout/format';
import { adjustCurrentRest, skipCurrentRest, type RestNotifier } from './service';

const RESTING_CHANNEL = 'rest_running';
/**
 * Channel settings cannot change after creation, so each sound and vibration choice has its own
 * channel. A change of sound, vibration or audio usage needs new ids, and the old channels are
 * deleted: _v2 in U8 (D35, longer sound), _v3 in U14 (D47, alarm usage and five vibrations).
 */
export const END_CHANNELS = {
  both: 'rest_end_sound_vibrate_v3',
  sound: 'rest_end_sound_v3',
  vibrate: 'rest_end_vibrate_v3',
  none: 'rest_end_silent_v3',
} as const;
export const OLD_END_CHANNELS = ['rest_end_sound_vibrate', 'rest_end_sound', 'rest_end_vibrate', 'rest_end_silent'].flatMap(
  (id) => [id, `${id}_v2`],
);
const CATEGORY = 'rest_actions';
const RESTING_ID = 'rest_resting';
const END_ID = 'rest_end';
const SOUND = 'rest_end.wav';

let setUp: Promise<void> | null = null;
let setUpLang: Lang | null = null;

/**
 * Once per language (U13): Android takes a new name for an existing channel and keeps its sound and
 * vibration, and the action buttons are replaced.
 */
function setUpOnce(): Promise<void> {
  if (!setUp || setUpLang !== getLang()) {
    setUpLang = getLang();
    const t = tr().rest;
    setUp = (async () => {
      for (const id of OLD_END_CHANNELS) await Notifications.deleteNotificationChannelAsync(id).catch(() => {});
      await Notifications.setNotificationChannelAsync(RESTING_CHANNEL, {
        name: t.channelResting,
        importance: AndroidImportance.LOW,
        sound: null,
        enableVibrate: false,
        lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
      });
      const end = (name: string, sound: boolean, vibrate: boolean) => ({
        name,
        importance: AndroidImportance.MAX,
        sound: sound ? SOUND : null,
        // An alarm, not a notification sound: Android mutes those in Vibrate and Silent mode (D47).
        audioAttributes: { usage: AndroidAudioUsage.ALARM, contentType: AndroidAudioContentType.SONIFICATION },
        enableVibrate: vibrate,
        vibrationPattern: vibrate ? REST_END_VIBRATION : undefined,
        lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
      });
      await Notifications.setNotificationChannelAsync(END_CHANNELS.both, end(t.over, true, true));
      await Notifications.setNotificationChannelAsync(END_CHANNELS.sound, end(t.channelSound, true, false));
      await Notifications.setNotificationChannelAsync(END_CHANNELS.vibrate, end(t.channelVibrate, false, true));
      await Notifications.setNotificationChannelAsync(END_CHANNELS.none, end(t.channelSilent, false, false));
      await Notifications.setNotificationCategoryAsync(CATEGORY, [
        { identifier: 'add15', buttonTitle: t.add15, options: { opensAppToForeground: false } },
        { identifier: 'skip', buttonTitle: t.skip, options: { opensAppToForeground: false } },
      ]);
    })().catch((e) => {
      setUp = null;
      throw e;
    });
  }
  return setUp;
}

function clock(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function endChannel(s: RestSwitches): string {
  if (s.sound && s.vibrate) return END_CHANNELS.both;
  if (s.sound) return END_CHANNELS.sound;
  if (s.vibrate) return END_CHANNELS.vibrate;
  return END_CHANNELS.none;
}

function kgReps(next: NextSet): string {
  const kg = next.weight_kg === null ? tr().bw : `${formatWeight(next.weight_kg)} ${tr().unit.kg}`;
  return next.reps === null ? kg : `${kg} × ${next.reps}`;
}

/**
 * Without the exact alarm permission Android delivers the end alert late, often only after the
 * screen is turned on. USE_EXACT_ALARM grants it on Android 13 and newer; on Android 12 the user
 * allows it once in the system settings screen this opens. A refusal keeps the in-app countdown.
 */
async function ensureExactAlarms(): Promise<void> {
  try {
    const exact = await Notifications.getExactAlarmPermissionsAsync();
    if (!exact.granted && exact.canAskAgain) await Notifications.requestExactAlarmPermissionsAsync();
  } catch (e) {
    console.warn('Exact alarm permission check failed', e);
  }
}

async function clear(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(END_ID).catch(() => {});
  await Notifications.dismissNotificationAsync(RESTING_ID).catch(() => {});
  await Notifications.dismissNotificationAsync(END_ID).catch(() => {});
}

export const platformNotifier: RestNotifier = {
  async prepare() {
    await setUpOnce();
    let perm = await Notifications.getPermissionsAsync();
    if (!perm.granted && perm.canAskAgain) perm = await Notifications.requestPermissionsAsync();
    if (perm.granted) await ensureExactAlarms();
    return perm.granted;
  },

  async show(state: RestState, next: NextSet | null, switches: RestSwitches) {
    await setUpOnce();
    await clear();
    const t = tr().rest;
    const at = restNames(state);
    const to = next ? restNames(next) : null;
    const data = { kind: 'rest', workoutId: state.workoutId };
    await Notifications.scheduleNotificationAsync({
      identifier: RESTING_ID,
      content: {
        title: t.notifyTitle(clock(state.endAt)),
        body: t.notifyBody(at.name, at.set),
        categoryIdentifier: CATEGORY,
        sticky: true,
        autoDismiss: false,
        data,
      },
      trigger: { channelId: RESTING_CHANNEL },
    });
    const rested = formatRestChip(Math.round(state.totalMs / 1000));
    await Notifications.scheduleNotificationAsync({
      identifier: END_ID,
      content: {
        title: to ? t.notifyOver(to.name, to.set) : t.over,
        body: next ? t.nextRested(kgReps(next), rested) : t.rested(rested),
        priority: 'max',
        data,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(state.endAt),
        channelId: endChannel(switches),
        // setAlarmClock(): delivered on time with the screen off; battery saving does not defer it
        // (a plain exact alarm can be deferred by minutes on some phones).
        delivery: 'alarmClock',
      },
    });
  },

  clear,
};

/**
 * Root layout calls this once: foreground notifications stay in the shade without a banner or
 * sound (the in-app bar alerts instead), +15 s and Skip act on the rest, a tap opens the workout.
 */
export function installRestNotifications(store: Store, onOpenWorkout: (workoutId: string) => void): () => void {
  Notifications.setNotificationHandler({
    handleNotification: async (n) => {
      const active = AppState.currentState === 'active';
      const isEnd = n.request.identifier === END_ID;
      return {
        shouldShowBanner: !active,
        shouldShowList: !(active && isEnd),
        shouldPlaySound: !active,
        shouldSetBadge: false,
      };
    },
  });

  const handle = async (response: Notifications.NotificationResponse) => {
    const data = response.notification.request.content.data as { kind?: string; workoutId?: string } | undefined;
    if (data?.kind !== 'rest') return;
    if (response.actionIdentifier === 'add15') await adjustCurrentRest(store, 1);
    else if (response.actionIdentifier === 'skip') await skipCurrentRest(store);
    else if (response.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER && data.workoutId) onOpenWorkout(data.workoutId);
    await Notifications.clearLastNotificationResponseAsync().catch(() => {});
  };

  const sub = Notifications.addNotificationResponseReceivedListener((r) => {
    handle(r).catch((e) => console.warn('Rest notification action failed', e));
  });
  Notifications.getLastNotificationResponseAsync()
    .then((r) => (r ? handle(r) : undefined))
    .catch(() => {});
  return () => sub.remove();
}
