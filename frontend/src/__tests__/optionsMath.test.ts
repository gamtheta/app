// 16 tests covering options pricing math
import {
  normCdf,
  normPdf,
  blackScholes,
  calcGreeks,
  legPnLAtExpiry,
  strategyPnL,
  payoffCurve,
  findBreakevens,
  probabilityOfProfit,
  maxProfitLoss,
  strategyGreeks,
} from '../lib/optionsMath';
import { OptionLeg } from '../types';

const future = (days: number) => new Date(Date.now() + days * 86400000).toISOString();

describe('optionsMath', () => {
  // 1
  test('normCdf returns ~0.5 at zero', () => {
    expect(normCdf(0)).toBeCloseTo(0.5, 3);
  });
  // 2
  test('normCdf bounded between 0 and 1', () => {
    expect(normCdf(-6)).toBeGreaterThanOrEqual(0);
    expect(normCdf(6)).toBeLessThanOrEqual(1);
    expect(normCdf(-6)).toBeLessThan(0.001);
    expect(normCdf(6)).toBeGreaterThan(0.999);
  });
  // 3
  test('normPdf peaks at zero and is symmetric', () => {
    expect(normPdf(0)).toBeGreaterThan(normPdf(1));
    expect(normPdf(-1)).toBeCloseTo(normPdf(1), 6);
  });
  // 4
  test('blackScholes ATM call > 0 with positive time', () => {
    const px = blackScholes({ S: 100, K: 100, T: 0.25, r: 0.04, sigma: 0.3, type: 'call' });
    expect(px).toBeGreaterThan(0);
  });
  // 5
  test('blackScholes put-call parity holds approximately', () => {
    const c = blackScholes({ S: 100, K: 100, T: 0.5, r: 0.04, sigma: 0.3, type: 'call' });
    const p = blackScholes({ S: 100, K: 100, T: 0.5, r: 0.04, sigma: 0.3, type: 'put' });
    // C - P ≈ S - K * e^(-rT)
    expect(c - p).toBeCloseTo(100 - 100 * Math.exp(-0.04 * 0.5), 2);
  });
  // 6
  test('blackScholes at expiry returns intrinsic value', () => {
    expect(blackScholes({ S: 110, K: 100, T: 0, r: 0.04, sigma: 0.3, type: 'call' })).toBe(10);
    expect(blackScholes({ S: 90, K: 100, T: 0, r: 0.04, sigma: 0.3, type: 'put' })).toBe(10);
    expect(blackScholes({ S: 90, K: 100, T: 0, r: 0.04, sigma: 0.3, type: 'call' })).toBe(0);
  });
  // 7
  test('call delta in (0,1), put delta in (-1,0)', () => {
    const callG = calcGreeks({ S: 100, K: 100, T: 0.25, r: 0.04, sigma: 0.3, type: 'call' });
    const putG = calcGreeks({ S: 100, K: 100, T: 0.25, r: 0.04, sigma: 0.3, type: 'put' });
    expect(callG.delta).toBeGreaterThan(0);
    expect(callG.delta).toBeLessThan(1);
    expect(putG.delta).toBeLessThan(0);
    expect(putG.delta).toBeGreaterThan(-1);
  });
  // 8
  test('gamma is non-negative', () => {
    const g = calcGreeks({ S: 100, K: 100, T: 0.25, r: 0.04, sigma: 0.3, type: 'call' });
    expect(g.gamma).toBeGreaterThanOrEqual(0);
  });
  // 9
  test('theta is negative for long ATM options', () => {
    const g = calcGreeks({ S: 100, K: 100, T: 0.25, r: 0.04, sigma: 0.3, type: 'call' });
    expect(g.theta).toBeLessThan(0);
  });
  // 10
  test('vega is positive', () => {
    const g = calcGreeks({ S: 100, K: 100, T: 0.25, r: 0.04, sigma: 0.3, type: 'call' });
    expect(g.vega).toBeGreaterThan(0);
  });
  // 11
  test('legPnLAtExpiry: long call ITM = (intrinsic - premium) * 100', () => {
    const leg: OptionLeg = { type: 'call', action: 'buy', strike: 100, premium: 2, expiration: future(30), quantity: 1 };
    expect(legPnLAtExpiry(leg, 105)).toBe((5 - 2) * 100);
  });
  // 12
  test('legPnLAtExpiry: short put OTM keeps premium', () => {
    const leg: OptionLeg = { type: 'put', action: 'sell', strike: 100, premium: 3, expiration: future(30), quantity: 1 };
    expect(legPnLAtExpiry(leg, 105)).toBe(3 * 100);
  });
  // 13
  test('strategyPnL is sum of leg P&Ls', () => {
    const legs: OptionLeg[] = [
      { type: 'call', action: 'buy', strike: 100, premium: 2, expiration: future(30), quantity: 1 },
      { type: 'call', action: 'sell', strike: 105, premium: 1, expiration: future(30), quantity: 1 },
    ];
    // bull spread @ 110: long pays (10-2)*100=800, short pays -(5-1)*100=-400 -> 400
    expect(strategyPnL(legs, 110)).toBe(400);
  });
  // 14
  test('payoffCurve length matches points', () => {
    const legs: OptionLeg[] = [
      { type: 'call', action: 'buy', strike: 100, premium: 2, expiration: future(30), quantity: 1 },
    ];
    expect(payoffCurve(legs, 100, 0.4, 60).length).toBe(60);
  });
  // 15
  test('findBreakevens locates a long-call breakeven', () => {
    const legs: OptionLeg[] = [
      { type: 'call', action: 'buy', strike: 100, premium: 2, expiration: future(30), quantity: 1 },
    ];
    const bes = findBreakevens(legs, 100);
    expect(bes.length).toBeGreaterThanOrEqual(1);
    // breakeven is around 102
    expect(Math.abs(bes[0] - 102)).toBeLessThan(0.5);
  });
  // 16
  test('probabilityOfProfit, maxProfitLoss, and strategyGreeks all return finite numbers', () => {
    const legs: OptionLeg[] = [
      { type: 'call', action: 'buy', strike: 100, premium: 2, expiration: future(30), quantity: 1 },
      { type: 'call', action: 'sell', strike: 110, premium: 1, expiration: future(30), quantity: 1 },
    ];
    const pop = probabilityOfProfit(legs, 100);
    expect(pop).toBeGreaterThanOrEqual(0);
    expect(pop).toBeLessThanOrEqual(1);
    const { maxProfit, maxLoss } = maxProfitLoss(legs, 100);
    expect(Number.isFinite(maxProfit)).toBe(true);
    expect(Number.isFinite(maxLoss)).toBe(true);
    const g = strategyGreeks(legs, 100);
    expect(Number.isFinite(g.delta)).toBe(true);
    expect(Number.isFinite(g.theta)).toBe(true);
  });
});
