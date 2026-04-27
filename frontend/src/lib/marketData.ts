// Mock market data provider with API fallback architecture.
// When EXPO_PUBLIC_POLYGON_API_KEY is set, getQuote/getIndices route through
// Polygon.io REST endpoints; otherwise deterministic mock data is returned.

import axios from 'axios';
import { MarketIndex, Quote, OptionContract } from '../types';
import { calcGreeks } from './optionsMath';

const POLYGON_KEY = process.env.EXPO_PUBLIC_POLYGON_API_KEY;
const POLYGON_BASE = 'https://api.polygon.io';
const polygonClient = axios.create({ baseURL: POLYGON_BASE, timeout: 8000 });

export const isLiveData = (): boolean => !!POLYGON_KEY;

const SYMBOLS: Record<string, { name: string; price: number; iv: number }> = {
  AAPL: { name: 'Apple Inc.', price: 192.45, iv: 0.28 },
  MSFT: { name: 'Microsoft Corp.', price: 420.18, iv: 0.24 },
  TSLA: { name: 'Tesla Inc.', price: 248.32, iv: 0.55 },
  NVDA: { name: 'NVIDIA Corp.', price: 875.6, iv: 0.42 },
  AMZN: { name: 'Amazon.com Inc.', price: 178.9, iv: 0.3 },
  META: { name: 'Meta Platforms', price: 502.15, iv: 0.32 },
  GOOGL: { name: 'Alphabet Inc.', price: 165.4, iv: 0.27 },
  SPY: { name: 'SPDR S&P 500 ETF', price: 521.34, iv: 0.16 },
  QQQ: { name: 'Invesco QQQ Trust', price: 442.78, iv: 0.2 },
  AMD: { name: 'Advanced Micro Devices', price: 162.5, iv: 0.45 },
};

const INDICES: MarketIndex[] = [
  { symbol: '^GSPC', name: 'S&P 500', price: 5234.18, change: 22.45, changePercent: 0.43 },
  { symbol: '^IXIC', name: 'NASDAQ', price: 16384.47, change: -45.12, changePercent: -0.27 },
  { symbol: '^DJI', name: 'DOW JONES', price: 38971.22, change: 88.31, changePercent: 0.23 },
  { symbol: '^RUT', name: 'RUSSELL 2K', price: 2092.55, change: 12.04, changePercent: 0.58 },
  { symbol: '^VIX', name: 'VIX', price: 14.32, change: -0.45, changePercent: -3.05 },
];

// Deterministic small jitter so values look "live" but stable per minute
function jitter(seed: number, range = 0.01): number {
  const minute = Math.floor(Date.now() / 60000);
  const x = Math.sin(seed * 9999 + minute) * 10000;
  return (x - Math.floor(x) - 0.5) * 2 * range;
}

export async function getIndices(): Promise<MarketIndex[]> {
  if (POLYGON_KEY) {
    try {
      const tickers = ['I:SPX', 'I:NDX', 'I:DJI', 'I:RUT', 'I:VIX'];
      const labels: Record<string, { sym: string; name: string }> = {
        'I:SPX': { sym: '^GSPC', name: 'S&P 500' },
        'I:NDX': { sym: '^IXIC', name: 'NASDAQ' },
        'I:DJI': { sym: '^DJI', name: 'DOW JONES' },
        'I:RUT': { sym: '^RUT', name: 'RUSSELL 2K' },
        'I:VIX': { sym: '^VIX', name: 'VIX' },
      };
      const out: MarketIndex[] = [];
      for (const t of tickers) {
        const r = await polygonClient.get(`/v2/aggs/ticker/${t}/prev`, {
          params: { adjusted: true, apiKey: POLYGON_KEY },
        });
        const item = r.data?.results?.[0];
        if (!item) continue;
        const change = item.c - item.o;
        out.push({
          symbol: labels[t].sym,
          name: labels[t].name,
          price: item.c,
          change,
          changePercent: (change / item.o) * 100,
        });
      }
      if (out.length > 0) return out;
    } catch (e) {
      console.log('Polygon getIndices failed, falling back to mock:', e);
    }
  }
  return INDICES.map((idx, i) => {
    const j = jitter(i + 1, 0.005);
    const newPrice = idx.price * (1 + j);
    const change = newPrice - (idx.price - idx.change);
    return {
      ...idx,
      price: newPrice,
      change,
      changePercent: (change / (idx.price - idx.change)) * 100,
    };
  });
}

export async function getQuote(symbol: string): Promise<Quote | null> {
  const sym = symbol.toUpperCase();
  if (POLYGON_KEY) {
    try {
      const r = await polygonClient.get(`/v2/aggs/ticker/${sym}/prev`, {
        params: { adjusted: true, apiKey: POLYGON_KEY },
      });
      const item = r.data?.results?.[0];
      if (item) {
        const change = item.c - item.o;
        return {
          symbol: sym,
          name: SYMBOLS[sym]?.name || sym,
          price: item.c,
          change,
          changePercent: (change / item.o) * 100,
          volume: item.v ?? 0,
          high: item.h ?? item.c,
          low: item.l ?? item.c,
          open: item.o ?? item.c,
          prevClose: item.o ?? item.c,
        };
      }
    } catch (e) {
      // fall through to mock
    }
  }
  const meta = SYMBOLS[sym];
  if (!meta) {
    // Synthesize a quote from symbol hash so unknown symbols still render
    const hash = [...sym].reduce((s, c) => s + c.charCodeAt(0), 0);
    const basePrice = 50 + (hash % 400);
    const j = jitter(hash, 0.02);
    const price = basePrice * (1 + j);
    const change = price * j;
    return {
      symbol: sym,
      name: sym,
      price,
      change,
      changePercent: j * 100,
      volume: 1_000_000 + (hash % 5_000_000),
      high: price * 1.02,
      low: price * 0.98,
      open: price - change * 0.6,
      prevClose: price - change,
    };
  }
  const j = jitter(sym.charCodeAt(0) + sym.length, 0.02);
  const price = meta.price * (1 + j);
  const change = meta.price * j;
  return {
    symbol: sym,
    name: meta.name,
    price,
    change,
    changePercent: j * 100,
    volume: 5_000_000 + Math.floor(Math.abs(j) * 50_000_000),
    high: price * 1.025,
    low: price * 0.975,
    open: meta.price * (1 + j * 0.4),
    prevClose: meta.price,
  };
}

export async function getQuotes(symbols: string[]): Promise<Quote[]> {
  const out: Quote[] = [];
  for (const s of symbols) {
    const q = await getQuote(s);
    if (q) out.push(q);
  }
  return out;
}

export async function searchSymbols(query: string): Promise<{ symbol: string; name: string }[]> {
  const q = query.toUpperCase();
  return Object.entries(SYMBOLS)
    .filter(([sym, meta]) => sym.includes(q) || meta.name.toUpperCase().includes(q))
    .map(([symbol, meta]) => ({ symbol, name: meta.name }));
}

// Generate option chain for a symbol & expiration
export async function getOptionChain(
  symbol: string,
  expirationDays = 30
): Promise<{ underlying: number; iv: number; expiration: string; calls: OptionContract[]; puts: OptionContract[] }> {
  const quote = await getQuote(symbol);
  const meta = SYMBOLS[symbol.toUpperCase()];
  const iv = meta?.iv ?? 0.3;
  const S = quote?.price ?? 100;
  const expirationDate = new Date(Date.now() + expirationDays * 24 * 60 * 60 * 1000);
  const expiration = expirationDate.toISOString().split('T')[0];
  const T = expirationDays / 365;

  // Generate strikes around the underlying (10 below, ATM, 10 above)
  const stepPct = 0.025;
  const calls: OptionContract[] = [];
  const puts: OptionContract[] = [];
  for (let i = -10; i <= 10; i++) {
    const strike = Math.round(S * (1 + i * stepPct) * 2) / 2; // round to .50
    if (strike <= 0) continue;
    const callGreeks = calcGreeks({ S, K: strike, T, r: 0.04, sigma: iv, type: 'call' });
    const putGreeks = calcGreeks({ S, K: strike, T, r: 0.04, sigma: iv, type: 'put' });
    // Use BS for theoretical mid; spread = 2-5%
    const callMid = Math.max(0.05, S - strike) + iv * S * Math.sqrt(T) * 0.4 * Math.exp(-Math.abs(i) * 0.05);
    const putMid = Math.max(0.05, strike - S) + iv * S * Math.sqrt(T) * 0.4 * Math.exp(-Math.abs(i) * 0.05);
    const spread = 0.04;
    calls.push({
      strike,
      type: 'call',
      bid: Math.max(0.01, callMid * (1 - spread)),
      ask: callMid * (1 + spread),
      last: callMid,
      iv,
      volume: Math.floor(Math.random() * 5000),
      openInterest: Math.floor(Math.random() * 20000),
      expiration,
      ...callGreeks,
    });
    puts.push({
      strike,
      type: 'put',
      bid: Math.max(0.01, putMid * (1 - spread)),
      ask: putMid * (1 + spread),
      last: putMid,
      iv,
      volume: Math.floor(Math.random() * 5000),
      openInterest: Math.floor(Math.random() * 20000),
      expiration,
      ...putGreeks,
    });
  }
  return { underlying: S, iv, expiration, calls, puts };
}

export const DEFAULT_WATCHLIST = ['AAPL', 'MSFT', 'TSLA', 'NVDA', 'SPY'];
