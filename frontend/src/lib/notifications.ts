// Local notifications + price-alert evaluator (native-facing wrapper)
// Pure logic lives in ./alertsLogic to keep unit tests free of RN/Expo deps.
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { api } from './api';

export { evaluateAlerts, AlertEvaluation } from './alertsLogic';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function requestNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'web') return true;
  try {
    const { status: existing } = await Notifications.getPermissionsAsync();
    if (existing === 'granted') return true;
    const { status } = await Notifications.requestPermissionsAsync();
    return status === 'granted';
  } catch (e) {
    console.log('Notification permission error:', e);
    return false;
  }
}

export async function fireLocalNotification(
  title: string,
  body: string,
  data: Record<string, any> = {},
) {
  if (Platform.OS === 'web') {
    console.log('[NOTIFY]', title, body);
    return;
  }
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title, body, data, sound: true },
      trigger: null,
    });
  } catch (e) {
    console.log('Notification fire error:', e);
  }
}

export type PushRegistrationStatus =
  | 'registered'
  | 'skipped-web'
  | 'skipped-emulator'
  | 'skipped-expo-go'
  | 'permission-denied'
  | 'no-project-id'
  | 'error';

/** Register this device for remote push and sync the token with the backend.
 *  Resilient: gracefully no-ops on web, in Expo Go (SDK 53+ removed remote push),
 *  or when no EAS projectId is configured. Safe to call multiple times. */
export async function registerForPushNotifications(): Promise<PushRegistrationStatus> {
  if (Platform.OS === 'web') return 'skipped-web';
  if (!Device.isDevice) return 'skipped-emulator';
  if (Constants.appOwnership === 'expo') {
    console.log('[push] Running in Expo Go — remote push not available.');
    return 'skipped-expo-go';
  }
  const permsOk = await requestNotificationPermissions();
  if (!permsOk) return 'permission-denied';

  try {
    const projectId =
      (Constants.expoConfig?.extra as any)?.eas?.projectId ||
      (Constants as any)?.easConfig?.projectId;
    if (!projectId) {
      console.log('[push] No EAS projectId — skipping token retrieval.');
      return 'no-project-id';
    }
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    if (!token) return 'error';
    await api.post('/auth/push-token', { token, platform: Platform.OS });
    return 'registered';
  } catch (e) {
    console.log('[push] registration failed', e);
    return 'error';
  }
}
