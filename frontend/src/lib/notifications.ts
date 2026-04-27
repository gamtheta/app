// Local notifications + price-alert evaluator (native-facing wrapper)
// Pure logic lives in ./alertsLogic to keep unit tests free of RN/Expo deps.
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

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
