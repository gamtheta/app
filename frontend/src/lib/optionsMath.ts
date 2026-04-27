// Black-Scholes model + Greeks + P&L utilities
// Pure functions, no external deps (uses approximations of normal CDF/PDF)

import { OptionLeg, Greeks } from '../types';

// Standard normal PDF
export function normPdf(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

// Standard normal CDF (Abramowitz & Stegun approximation 26.2.17)
export function normCdf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x) / Math.sqrt(2);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-ax * ax);
  return 0.5 * (1 + sign * y);
}

export interface BSInputs {
  S: number; // underlying price
  K: number; // strike
  T: number; // time to expiration (years)
  r: number; // risk-free rate (annual, decimal)
  sigma: number; // implied volatility (annual, decimal)
  type: 'call' | 'put';
}

export function blackScholes({ S, K, T, r, sigma, type }: BSInputs): number {
  if (T <= 0) {
    return type === 'call' ? Math.max(0, S - K) : Math.max(0, K - S);
  }
  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * Math.sqrt(T));
  const d2 = d1 - sigma * Math.sqrt(T);
  if (type === 'call') {
    return S * normCdf(d1) - K * Math.exp(-r * T) * normCdf(d2);
  }
  return K * Math.exp(-r * T) * normCdf(-d2) - S * normCdf(-d1);
}

export function calcGreeks(inputs: BSInputs): Greeks {
  const { S, K, T, r, sigma, type } = inputs;
  if (T <= 0) {
    return { delta: 0, gamma: 0, theta: 0, vega: 0 };
  }
  const sqrtT = Math.sqrt(T);
  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;
  const pdf = normPdf(d1);
  const delta = type === 'call' ? normCdf(d1) : normCdf(d1) - 1;
  const gamma = pdf / (S * sigma * sqrtT);
  // theta per day
  const thetaAnnual =
    type === 'call'
      ? -(S * pdf * sigma) / (2 * sqrtT) - r * K * Math.exp(-r * T) * normCdf(d2)
      : -(S * pdf * sigma) / (2 * sqrtT) + r * K * Math.exp(-r * T) * normCdf(-d2);
  const theta = thetaAnnual / 365;
  const vega = (S * pdf * sqrtT) / 100; // per 1% change in IV
  return { delta, gamma, theta, vega };
}

// At expiration P&L for a single leg given underlying price
export function legPnLAtExpiry(leg: OptionLeg, underlyingPrice: number): number {
  const intrinsic =
    leg.type === 'call'
      ? Math.max(0, underlyingPrice - leg.strike)
      : Math.max(0, leg.strike - underlyingPrice);
  const sign = leg.action === 'buy' ? 1 : -1;
  // value at expiry minus premium paid (or plus premium received)
  const perContract = sign * (intrinsic - leg.premium);
  return perContract * leg.quantity * 100; // 100 shares per contract
}

// Strategy P&L at expiration as function of underlying price
export function strategyPnL(legs: OptionLeg[], underlyingPrice: number): number {
  return legs.reduce((sum, leg) => sum + legPnLAtExpiry(leg, underlyingPrice), 0);
}

// Build a payoff curve over a price range
export function payoffCurve(
  legs: OptionLeg[],
  centerPrice: number,
  range = 0.4,
  points = 80
): { price: number; pnl: number }[] {
  const min = centerPrice * (1 - range);
  const max = centerPrice * (1 + range);
  const step = (max - min) / (points - 1);
  const out: { price: number; pnl: number }[] = [];
  for (let i = 0; i < points; i++) {
    const price = min + step * i;
    out.push({ price, pnl: strategyPnL(legs, price) });
  }
  return out;
}

// Find breakeven points (where pnl crosses zero) by scanning
export function findBreakevens(legs: OptionLeg[], centerPrice: number): number[] {
  const curve = payoffCurve(legs, centerPrice, 0.6, 400);
  const breakevens: number[] = [];
  for (let i = 1; i < curve.length; i++) {
    const a = curve[i - 1];
    const b = curve[i];
    if ((a.pnl <= 0 && b.pnl > 0) || (a.pnl >= 0 && b.pnl < 0)) {
      // linear interpolate
      const t = a.pnl / (a.pnl - b.pnl);
      breakevens.push(a.price + t * (b.price - a.price));
    }
  }
  return breakevens;
}

// Estimate probability of profit using log-normal distribution at expiration
// Uses average expiration across legs (in years) and a default IV.
export function probabilityOfProfit(
  legs: OptionLeg[],
  S: number,
  iv = 0.3,
  r = 0.04
): number {
  if (legs.length === 0) return 0;
  // average T in years
  const now = Date.now();
  const avgT =
    legs.reduce((sum, leg) => {
      const t = (new Date(leg.expiration).getTime() - now) / (1000 * 60 * 60 * 24 * 365);
      return sum + Math.max(t, 1 / 365);
    }, 0) / legs.length;

  // monte-carlo-ish: sample 2000 prices
  let wins = 0;
  const N = 2000;
  for (let i = 0; i < N; i++) {
    // box-muller
    const u1 = Math.random() || 1e-9;
    const u2 = Math.random();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    const drift = (r - 0.5 * iv * iv) * avgT;
    const diffusion = iv * Math.sqrt(avgT) * z;
    const ST = S * Math.exp(drift + diffusion);
    if (strategyPnL(legs, ST) > 0) wins++;
  }
  return wins / N;
}

// Maximum profit/loss approximation by scanning a wide range
export function maxProfitLoss(legs: OptionLeg[], centerPrice: number): { maxProfit: number; maxLoss: number } {
  const curve = payoffCurve(legs, centerPrice, 1.2, 500);
  let maxProfit = -Infinity;
  let maxLoss = Infinity;
  curve.forEach((p) => {
    if (p.pnl > maxProfit) maxProfit = p.pnl;
    if (p.pnl < maxLoss) maxLoss = p.pnl;
  });
  return { maxProfit, maxLoss };
}

// Aggregate Greeks for a strategy at a given underlying price
export function strategyGreeks(
  legs: OptionLeg[],
  S: number,
  iv = 0.3,
  r = 0.04
): Greeks {
  const now = Date.now();
  const totals: Greeks = { delta: 0, gamma: 0, theta: 0, vega: 0 };
  legs.forEach((leg) => {
    const T = Math.max(
      (new Date(leg.expiration).getTime() - now) / (1000 * 60 * 60 * 24 * 365),
      1 / 365
    );
    const g = calcGreeks({ S, K: leg.strike, T, r, sigma: iv, type: leg.type });
    const sign = leg.action === 'buy' ? 1 : -1;
    totals.delta += sign * g.delta * leg.quantity;
    totals.gamma += sign * g.gamma * leg.quantity;
    totals.theta += sign * g.theta * leg.quantity;
    totals.vega += sign * g.vega * leg.quantity;
  });
  return totals;
}
