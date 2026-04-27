// Pure-JS alert evaluation logic (no native / expo imports)
// Isolated from notifications.ts so it can be unit-tested without mocking RN/Expo.
import { PriceAlert, Quote } from '../types';

export interface AlertEvaluation {
  alert: PriceAlert;
  triggered: boolean;
  currentPrice: number;
}

export function evaluateAlerts(
  alerts: PriceAlert[],
  quotes: Record<string, Quote>,
): AlertEvaluation[] {
  return alerts
    .filter((a) => a.enabled && !a.triggered)
    .map((alert) => {
      const q = quotes[alert.symbol.toUpperCase()];
      if (!q) return { alert, triggered: false, currentPrice: 0 };
      const triggered =
        alert.direction === 'above'
          ? q.price >= alert.target_price
          : q.price <= alert.target_price;
      return { alert, triggered, currentPrice: q.price };
    });
}
