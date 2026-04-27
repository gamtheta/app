// 12 tests covering price-alert evaluation logic
import { evaluateAlerts } from '../lib/alertsLogic';
import { PriceAlert, Quote } from '../types';

const baseAlert = (over: Partial<PriceAlert>): PriceAlert => ({
  id: 'a',
  user_id: 'u',
  symbol: 'AAPL',
  target_price: 200,
  direction: 'above',
  enabled: true,
  triggered: false,
  created_at: new Date().toISOString(),
  ...over,
});

const baseQuote = (price: number, sym = 'AAPL'): Quote => ({
  symbol: sym,
  name: sym,
  price,
  change: 0,
  changePercent: 0,
  volume: 0,
  high: price,
  low: price,
  open: price,
  prevClose: price,
});

describe('price alerts evaluation', () => {
  // 1
  test('above-direction triggers when current >= target', () => {
    const a = baseAlert({ direction: 'above', target_price: 200 });
    const ev = evaluateAlerts([a], { AAPL: baseQuote(205) });
    expect(ev[0].triggered).toBe(true);
  });
  // 2
  test('above-direction does NOT trigger when current < target', () => {
    const a = baseAlert({ direction: 'above', target_price: 200 });
    const ev = evaluateAlerts([a], { AAPL: baseQuote(195) });
    expect(ev[0].triggered).toBe(false);
  });
  // 3
  test('below-direction triggers when current <= target', () => {
    const a = baseAlert({ direction: 'below', target_price: 100 });
    const ev = evaluateAlerts([a], { AAPL: baseQuote(95) });
    expect(ev[0].triggered).toBe(true);
  });
  // 4
  test('below-direction does NOT trigger when current > target', () => {
    const a = baseAlert({ direction: 'below', target_price: 100 });
    const ev = evaluateAlerts([a], { AAPL: baseQuote(110) });
    expect(ev[0].triggered).toBe(false);
  });
  // 5
  test('disabled alerts are filtered out entirely', () => {
    const a = baseAlert({ enabled: false });
    const ev = evaluateAlerts([a], { AAPL: baseQuote(999) });
    expect(ev).toHaveLength(0);
  });
  // 6
  test('already-triggered alerts are filtered out', () => {
    const a = baseAlert({ triggered: true });
    const ev = evaluateAlerts([a], { AAPL: baseQuote(999) });
    expect(ev).toHaveLength(0);
  });
  // 7
  test('symbol with no quote does not crash and reports not triggered', () => {
    const a = baseAlert({ symbol: 'XYZ' });
    const ev = evaluateAlerts([a], {});
    expect(ev[0].triggered).toBe(false);
    expect(ev[0].currentPrice).toBe(0);
  });
  // 8
  test('boundary equality counts as triggered for above', () => {
    const a = baseAlert({ direction: 'above', target_price: 200 });
    const ev = evaluateAlerts([a], { AAPL: baseQuote(200) });
    expect(ev[0].triggered).toBe(true);
  });
  // 9
  test('boundary equality counts as triggered for below', () => {
    const a = baseAlert({ direction: 'below', target_price: 200 });
    const ev = evaluateAlerts([a], { AAPL: baseQuote(200) });
    expect(ev[0].triggered).toBe(true);
  });
  // 10
  test('multiple alerts evaluated independently', () => {
    const a1 = baseAlert({ id: '1', symbol: 'AAPL', target_price: 200, direction: 'above' });
    const a2 = baseAlert({ id: '2', symbol: 'TSLA', target_price: 250, direction: 'below' });
    const ev = evaluateAlerts([a1, a2], { AAPL: baseQuote(210, 'AAPL'), TSLA: baseQuote(260, 'TSLA') });
    expect(ev.find((e) => e.alert.id === '1')!.triggered).toBe(true);
    expect(ev.find((e) => e.alert.id === '2')!.triggered).toBe(false);
  });
  // 11
  test('symbol case-insensitive: alert symbol matched via uppercase quote map key', () => {
    const a = baseAlert({ symbol: 'aapl', direction: 'above', target_price: 200 });
    const ev = evaluateAlerts([a], { AAPL: baseQuote(205) });
    expect(ev[0].triggered).toBe(true);
  });
  // 12
  test('returned array length matches active+untriggered alerts', () => {
    const list: PriceAlert[] = [
      baseAlert({ id: '1' }),
      baseAlert({ id: '2', enabled: false }),
      baseAlert({ id: '3', triggered: true }),
      baseAlert({ id: '4' }),
    ];
    const ev = evaluateAlerts(list, { AAPL: baseQuote(100) });
    expect(ev).toHaveLength(2);
  });
});
