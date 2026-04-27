// Local notifications + price-alert evaluator
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { PriceAlert, Quote } from '../types';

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

export async function fireLocalNotification(title: string, body: string, data: Record<string, any> = {}) {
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

export interface AlertEvaluation {
  alert: PriceAlert;
  triggered: boolean;
  currentPrice: number;
}

export function evaluateAlerts(alerts: PriceAlert[], quotes: Record<string, Quote>): AlertEvaluation[] {
  return alerts
    .filter((a) => a.enabled && !a.triggered)
    .map((alert) => {
      const q = quotes[alert.symbol.toUpperCase()];
      if (!q) return { alert, triggered: false, currentPrice: 0 };
      const triggered =
        alert.direction === 'above' ? q.price >= alert.target_price : q.price <= alert.target_price;
      return { alert, triggered, currentPrice: q.price };
    });
}
