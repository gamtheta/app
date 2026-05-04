// Background polling for price alerts.
// Uses expo-background-fetch + expo-task-manager to wake the app every ~15 min
// and fire local notifications for any alerts that have just crossed threshold.
//
// SAFE NO-OP when running inside Expo Go (SDK 53+) because background-fetch +
// task-manager are not supported there. Detection: Constants.appOwnership === 'expo'.

import * as TaskManager from 'expo-task-manager';
import * as BackgroundFetch from 'expo-background-fetch';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';

import { evaluateAlerts } from './alertsLogic';
import { fireLocalNotification } from './notifications';
import { getQuotes } from './marketData';
import { PriceAlert, Quote } from '../types';

export const PRICE_ALERT_TASK = 'com.optionsanalyzer.priceAlerts';

type BackgroundStatus =
  | 'registered'
  | 'unavailable-expo-go'
  | 'unavailable-platform'
  | 'error';

let lastStatus: BackgroundStatus | null = null;
export const getBackgroundStatus = (): BackgroundStatus | null => lastStatus;

/** True when running inside Expo Go (where background tasks are not supported). */
export function isExpoGo(): boolean {
  // Expo Go: appOwnership === 'expo'. Standalone/dev builds: 'standalone' or null.
  // Constants.appOwnership may be undefined on web, treat as not-expo-go.
  return Constants.appOwnership === 'expo';
}

// --------- Task body (runs in a sandboxed background context) ---------
TaskManager.defineTask(PRICE_ALERT_TASK, async () => {
  try {
    const token = await AsyncStorage.getItem('access_token');
    if (!token) return BackgroundFetch.BackgroundFetchResult.NoData;

    const base = process.env.EXPO_PUBLIC_BACKEND_URL || '';
    const headers = { Authorization: `Bearer ${token}` } as const;
    const alertsRes = await axios.get<PriceAlert[]>(`${base}/api/alerts`, { headers, timeout: 8000 });
    const alerts = alertsRes.data.filter((a) => a.enabled && !a.triggered);
    if (alerts.length === 0) return BackgroundFetch.BackgroundFetchResult.NoData;

    const symbols = Array.from(new Set(alerts.map((a) => a.symbol)));
    const quotes = await getQuotes(symbols);
    const quoteMap: Record<string, Quote> = {};
    quotes.forEach((q) => (quoteMap[q.symbol] = q));

    const evaluations = evaluateAlerts(alerts, quoteMap);
    let fired = 0;
    for (const ev of evaluations) {
      if (!ev.triggered) continue;
      fired += 1;
      try {
        await axios.put(
          `${base}/api/alerts/${ev.alert.id}`,
          { ...ev.alert, triggered: true },
          { headers, timeout: 8000 },
        );
      } catch {
        // swallow — next run will retry
      }
      await fireLocalNotification(
        `${ev.alert.symbol} hit $${ev.alert.target_price.toFixed(2)}`,
        `Current price: $${ev.currentPrice.toFixed(2)} (target ${ev.alert.direction})`,
        { alertId: ev.alert.id, source: 'background' },
      );
    }

    return fired > 0
      ? BackgroundFetch.BackgroundFetchResult.NewData
      : BackgroundFetch.BackgroundFetchResult.NoData;
  } catch (e) {
    console.log('[bg-task] error', e);
    return BackgroundFetch.BackgroundFetchResult.Failed;
  }
});

// --------- Registration ---------
export async function registerBackgroundAlertCheck(
  minIntervalSeconds = 15 * 60,
): Promise<BackgroundStatus> {
  if (Platform.OS === 'web') {
    lastStatus = 'unavailable-platform';
    return lastStatus;
  }
  if (isExpoGo()) {
    console.log('[bg-task] Skipping background registration: running in Expo Go.');
    lastStatus = 'unavailable-expo-go';
    return lastStatus;
  }
  try {
    const already = await TaskManager.isTaskRegisteredAsync(PRICE_ALERT_TASK);
    if (!already) {
      await BackgroundFetch.registerTaskAsync(PRICE_ALERT_TASK, {
        minimumInterval: minIntervalSeconds,
        stopOnTerminate: false,
        startOnBoot: true,
      });
    }
    lastStatus = 'registered';
    return lastStatus;
  } catch (e) {
    console.log('[bg-task] registration failed', e);
    lastStatus = 'error';
    return lastStatus;
  }
}

export async function unregisterBackgroundAlertCheck() {
  try {
    const already = await TaskManager.isTaskRegisteredAsync(PRICE_ALERT_TASK);
    if (already) await BackgroundFetch.unregisterTaskAsync(PRICE_ALERT_TASK);
  } catch {
    // ignore
  }
}
