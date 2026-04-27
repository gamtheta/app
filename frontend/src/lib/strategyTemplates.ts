// 7 strategy templates that build legs from underlying price and expiration
import { OptionLeg } from '../types';

export interface StrategyTemplate {
  id: string;
  name: string;
  description: string;
  outlook: 'bullish' | 'bearish' | 'neutral' | 'volatile';
  risk: 'limited' | 'unlimited';
  build: (S: number, expiration: string) => OptionLeg[];
}

const round = (x: number) => Math.round(x * 2) / 2;

export const STRATEGY_TEMPLATES: StrategyTemplate[] = [
  {
    id: 'covered_call',
    name: 'Covered Call',
    description: 'Sell a call against owned stock. Income strategy when neutral-to-slightly-bullish.',
    outlook: 'neutral',
    risk: 'limited',
    build: (S, expiration) => [
      { type: 'call', action: 'sell', strike: round(S * 1.05), premium: round(S * 0.02), expiration, quantity: 1 },
    ],
  },
  {
    id: 'protective_put',
    name: 'Protective Put',
    description: 'Buy a put to insure long stock. Pay premium for downside protection.',
    outlook: 'bullish',
    risk: 'limited',
    build: (S, expiration) => [
      { type: 'put', action: 'buy', strike: round(S * 0.95), premium: round(S * 0.018), expiration, quantity: 1 },
    ],
  },
  {
    id: 'iron_condor',
    name: 'Iron Condor',
    description: 'Sell OTM call & put spreads. Profit when underlying stays in a range.',
    outlook: 'neutral',
    risk: 'limited',
    build: (S, expiration) => [
      { type: 'put', action: 'sell', strike: round(S * 0.95), premium: round(S * 0.012), expiration, quantity: 1 },
      { type: 'put', action: 'buy', strike: round(S * 0.9), premium: round(S * 0.005), expiration, quantity: 1 },
      { type: 'call', action: 'sell', strike: round(S * 1.05), premium: round(S * 0.012), expiration, quantity: 1 },
      { type: 'call', action: 'buy', strike: round(S * 1.1), premium: round(S * 0.005), expiration, quantity: 1 },
    ],
  },
  {
    id: 'bull_call_spread',
    name: 'Bull Call Spread',
    description: 'Buy a call, sell a higher-strike call. Defined-risk bullish play.',
    outlook: 'bullish',
    risk: 'limited',
    build: (S, expiration) => [
      { type: 'call', action: 'buy', strike: round(S * 1.0), premium: round(S * 0.025), expiration, quantity: 1 },
      { type: 'call', action: 'sell', strike: round(S * 1.05), premium: round(S * 0.012), expiration, quantity: 1 },
    ],
  },
  {
    id: 'bear_put_spread',
    name: 'Bear Put Spread',
    description: 'Buy a put, sell a lower-strike put. Defined-risk bearish play.',
    outlook: 'bearish',
    risk: 'limited',
    build: (S, expiration) => [
      { type: 'put', action: 'buy', strike: round(S * 1.0), premium: round(S * 0.025), expiration, quantity: 1 },
      { type: 'put', action: 'sell', strike: round(S * 0.95), premium: round(S * 0.012), expiration, quantity: 1 },
    ],
  },
  {
    id: 'straddle',
    name: 'Long Straddle',
    description: 'Buy ATM call + ATM put. Profits on a big move in either direction.',
    outlook: 'volatile',
    risk: 'limited',
    build: (S, expiration) => [
      { type: 'call', action: 'buy', strike: round(S), premium: round(S * 0.025), expiration, quantity: 1 },
      { type: 'put', action: 'buy', strike: round(S), premium: round(S * 0.025), expiration, quantity: 1 },
    ],
  },
  {
    id: 'iron_butterfly',
    name: 'Iron Butterfly',
    description: 'Sell ATM call & put, buy wings. High premium, narrow profit zone.',
    outlook: 'neutral',
    risk: 'limited',
    build: (S, expiration) => [
      { type: 'put', action: 'sell', strike: round(S), premium: round(S * 0.025), expiration, quantity: 1 },
      { type: 'put', action: 'buy', strike: round(S * 0.93), premium: round(S * 0.008), expiration, quantity: 1 },
      { type: 'call', action: 'sell', strike: round(S), premium: round(S * 0.025), expiration, quantity: 1 },
      { type: 'call', action: 'buy', strike: round(S * 1.07), premium: round(S * 0.008), expiration, quantity: 1 },
    ],
  },
];

export function getTemplate(id: string): StrategyTemplate | undefined {
  return STRATEGY_TEMPLATES.find((t) => t.id === id);
}
