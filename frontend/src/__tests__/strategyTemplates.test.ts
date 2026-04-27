// 10 tests covering the strategy templates
import { STRATEGY_TEMPLATES, getTemplate } from '../lib/strategyTemplates';

const future30 = new Date(Date.now() + 30 * 86400000).toISOString();

describe('strategyTemplates', () => {
  // 1
  test('exposes all 7 templates', () => {
    const ids = STRATEGY_TEMPLATES.map((t) => t.id).sort();
    expect(ids).toEqual([
      'bear_put_spread',
      'bull_call_spread',
      'covered_call',
      'iron_butterfly',
      'iron_condor',
      'protective_put',
      'straddle',
    ]);
  });
  // 2
  test('each template has name/outlook/risk/build', () => {
    STRATEGY_TEMPLATES.forEach((t) => {
      expect(t.name).toBeTruthy();
      expect(['bullish', 'bearish', 'neutral', 'volatile']).toContain(t.outlook);
      expect(['limited', 'unlimited']).toContain(t.risk);
      expect(typeof t.build).toBe('function');
    });
  });
  // 3
  test('covered_call produces 1 short call leg', () => {
    const legs = getTemplate('covered_call')!.build(100, future30);
    expect(legs).toHaveLength(1);
    expect(legs[0].type).toBe('call');
    expect(legs[0].action).toBe('sell');
  });
  // 4
  test('protective_put produces 1 long put leg', () => {
    const legs = getTemplate('protective_put')!.build(100, future30);
    expect(legs).toHaveLength(1);
    expect(legs[0].type).toBe('put');
    expect(legs[0].action).toBe('buy');
  });
  // 5
  test('iron_condor produces 4 legs (2 puts + 2 calls)', () => {
    const legs = getTemplate('iron_condor')!.build(100, future30);
    expect(legs).toHaveLength(4);
    expect(legs.filter((l) => l.type === 'call').length).toBe(2);
    expect(legs.filter((l) => l.type === 'put').length).toBe(2);
  });
  // 6
  test('bull_call_spread produces 2 calls (1 buy, 1 sell)', () => {
    const legs = getTemplate('bull_call_spread')!.build(100, future30);
    expect(legs).toHaveLength(2);
    expect(legs.every((l) => l.type === 'call')).toBe(true);
    expect(legs.filter((l) => l.action === 'buy').length).toBe(1);
    expect(legs.filter((l) => l.action === 'sell').length).toBe(1);
  });
  // 7
  test('bear_put_spread produces 2 puts (1 buy, 1 sell)', () => {
    const legs = getTemplate('bear_put_spread')!.build(100, future30);
    expect(legs.every((l) => l.type === 'put')).toBe(true);
    expect(legs.filter((l) => l.action === 'buy').length).toBe(1);
    expect(legs.filter((l) => l.action === 'sell').length).toBe(1);
  });
  // 8
  test('straddle produces ATM call + put both bought', () => {
    const legs = getTemplate('straddle')!.build(100, future30);
    expect(legs).toHaveLength(2);
    expect(legs.every((l) => l.action === 'buy')).toBe(true);
    expect(legs.find((l) => l.type === 'call')!.strike).toBe(100);
    expect(legs.find((l) => l.type === 'put')!.strike).toBe(100);
  });
  // 9
  test('iron_butterfly produces 4 legs ATM short with wings', () => {
    const legs = getTemplate('iron_butterfly')!.build(100, future30);
    expect(legs).toHaveLength(4);
    expect(legs.filter((l) => l.action === 'sell').length).toBe(2);
    expect(legs.filter((l) => l.action === 'buy').length).toBe(2);
  });
  // 10
  test('getTemplate returns undefined for unknown id', () => {
    expect(getTemplate('does_not_exist')).toBeUndefined();
  });
});
