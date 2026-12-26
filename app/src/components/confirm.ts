/** A yes/no question that works on Android (Alert) and on web (window.confirm). */
import { Alert, Platform } from 'react-native';

import { tr } from '@/i18n';

export function confirm(title: string, message: string, okLabel = tr().ok, destructive = false): Promise<boolean> {
  if (Platform.OS === 'web') {
    return Promise.resolve(typeof window !== 'undefined' && window.confirm(`${title}\n\n${message}`));
  }
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: tr().cancel, style: 'cancel', onPress: () => resolve(false) },
        { text: okLabel, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
