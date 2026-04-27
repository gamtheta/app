// 11 tests covering the mock data provider
import {
  getIndices,
  getQuote,
  getQuotes,
  searchSymbols,
  getOptionChain,
  isLiveData,
  DEFAULT_WATCHLIST,
} from '../lib/marketData';

describe('marketData', () => {
  // 1
  test('getIndices returns at least 5 entries', async () => {
    const idx = await getIndices();
    expect(idx.length).toBeGreaterThanOrEqual(5);
  });
  // 2
  test('each index has a symbol/name/price/change/changePercent', async () => {
    const idx = await getIndices();
    idx.forEach((i) => {
      expect(typeof i.symbol).toBe('string');
      expect(typeof i.name).toBe('string');
      expect(typeof i.price).toBe('number');
      expect(typeof i.change).toBe('number');
      expect(typeof i.changePercent).toBe('number');
    });
  });
  // 3
  test('getQuote known symbol returns full Quote shape', async () => {
    const q = await getQuote('AAPL');
    expect(q).not.toBeNull();
    expect(q!.symbol).toBe('AAPL');
    expect(q!.price).toBeGreaterThan(0);
    expect(typeof q!.high).toBe('number');
  });
  // 4
  test('getQuote unknown symbol still returns synthetic data', async () => {
    const q = await getQuote('ZZZQ');
    expect(q).not.toBeNull();
    expect(q!.symbol).toBe('ZZZQ');
    expect(q!.price).toBeGreaterThan(0);
  });
  // 5
  test('getQuote symbol normalised to uppercase', async () => {
    const q = await getQuote('aapl');
    expect(q!.symbol).toBe('AAPL');
  });
  // 6
  test('getQuotes returns same length as input', async () => {
    const qs = await getQuotes(['AAPL', 'MSFT', 'TSLA']);
    expect(qs.length).toBe(3);
  });
  // 7
  test('searchSymbols matches by ticker', async () => {
    const r = await searchSymbols('AAP');
    expect(r.find((x) => x.symbol === 'AAPL')).toBeTruthy();
  });
  // 8
  test('searchSymbols matches by name', async () => {
    const r = await searchSymbols('Tesla');
    expect(r.find((x) => x.symbol === 'TSLA')).toBeTruthy();
  });
  // 9
  test('getOptionChain returns calls and puts for the same strikes', async () => {
    const chain = await getOptionChain('AAPL', 30);
    expect(chain.calls.length).toBe(chain.puts.length);
    expect(chain.underlying).toBeGreaterThan(0);
  });
  // 10
  test('option chain contracts have IV propagated', async () => {
    const chain = await getOptionChain('TSLA', 30);
    chain.calls.forEach((c) => expect(c.iv).toBe(chain.iv));
    chain.puts.forEach((p) => expect(p.iv).toBe(chain.iv));
  });
  // 11
  test('DEFAULT_WATCHLIST is non-empty and isLiveData returns boolean', () => {
    expect(DEFAULT_WATCHLIST.length).toBeGreaterThan(0);
    expect(typeof isLiveData()).toBe('boolean');
  });
});
