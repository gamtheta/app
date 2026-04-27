export type OptionType = 'call' | 'put';
export type OptionAction = 'buy' | 'sell';

export interface OptionLeg {
  type: OptionType;
  action: OptionAction;
  strike: number;
  premium: number;
  expiration: string; // ISO date
  quantity: number;
}

export interface Greeks {
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
}

export interface OptionContract {
  strike: number;
  type: OptionType;
  bid: number;
  ask: number;
  last: number;
  iv: number;
  volume: number;
  openInterest: number;
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
  expiration: string;
}

export interface MarketIndex {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
}

export interface Quote {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  volume: number;
  high: number;
  low: number;
  open: number;
  prevClose: number;
}

export interface Strategy {
  id: string;
  user_id: string;
  name: string;
  symbol: string;
  template?: string;
  legs: OptionLeg[];
  underlying_price: number;
  notes?: string;
  created_at: string;
}

export interface Trade {
  id: string;
  user_id: string;
  strategy_id?: string;
  name: string;
  symbol: string;
  legs: OptionLeg[];
  underlying_price: number;
  entry_price: number;
  current_price: number;
  status: 'active' | 'closed';
  pnl: number;
  notes?: string;
  created_at: string;
}

export interface PriceAlert {
  id: string;
  user_id: string;
  symbol: string;
  target_price: number;
  direction: 'above' | 'below';
  enabled: boolean;
  triggered: boolean;
  created_at: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  preferences: {
    default_expiration_days?: number;
    risk_tolerance?: 'low' | 'moderate' | 'high';
    theme?: 'dark' | 'light';
  };
  created_at: string;
}
