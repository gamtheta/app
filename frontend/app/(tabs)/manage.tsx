import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTheme } from '../../src/contexts/ThemeContext';
import { api } from '../../src/lib/api';
import { Trade } from '../../src/types';
import { strategyPnL, strategyGreeks, findBreakevens } from '../../src/lib/optionsMath';
import { getQuotes } from '../../src/lib/marketData';

type Urgency = 'high' | 'medium' | 'low';

function getAdjustment(t: Trade): { urgency: Urgency; title: string; suggestion: string } | null {
  const pnlPct = t.entry_price === 0 ? 0 : (t.pnl / Math.max(1, Math.abs(t.entry_price * 100))) * 100;
  if (pnlPct < -50) {
    return {
      urgency: 'high',
      title: 'Roll Suggested',
      suggestion: 'Trade is down >50%. Consider rolling out in time or to lower strikes to reduce loss.',
    };
  }
  if (pnlPct < -25) {
    return {
      urgency: 'medium',
      title: 'Watch Closely',
      suggestion: 'Position drawdown >25%. Define an exit plan or hedge with a protective leg.',
    };
  }
  if (pnlPct > 50) {
    return {
      urgency: 'low',
      title: 'Take Profits',
      suggestion: 'Up >50% — close or roll up to lock in gains.',
    };
  }
  return null;
}

export default function ManageScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [trades, setTrades] = useState<Trade[]>([]);
  const [loading, setLoading] = useState(true);
  const [whatIfTrade, setWhatIfTrade] = useState<Trade | null>(null);
  const [whatIfPrice, setWhatIfPrice] = useState(0);

  const load = useCallback(async () => {
    try {
      const r = await api.get('/trades');
      const live = r.data as Trade[];
      // Refresh current_price from market data
      if (live.length > 0) {
        const symbols = Array.from(new Set(live.map((t) => t.symbol)));
        const quotes = await getQuotes(symbols);
        const map: Record<string, number> = {};
        quotes.forEach((q) => (map[q.symbol] = q.price));
        const updated = live.map((t) => {
          const px = map[t.symbol] ?? t.current_price;
          const pnl = strategyPnL(t.legs, px) - strategyPnL(t.legs, t.underlying_price);
          // pnl simplification: vs original underlying
          return { ...t, current_price: px, pnl: strategyPnL(t.legs, px) };
        });
        setTrades(updated);
      } else {
        setTrades(live);
      }
    } catch (e) {
      console.log(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );
  useEffect(() => {
    load();
  }, [load]);

  const closeTrade = async (t: Trade) => {
    await api.put(`/trades/${t.id}`, { ...t, status: 'closed' });
    load();
  };

  const openWhatIf = (t: Trade) => {
    setWhatIfTrade(t);
    setWhatIfPrice(t.current_price);
  };

  const fmt = (n: number) =>
    `${n >= 0 ? '+' : ''}$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Manage</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>Active trades & adjustments</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        {loading ? (
          <ActivityIndicator color={colors.gain} style={{ marginTop: 24 }} />
        ) : trades.filter((t) => t.status === 'active').length === 0 ? (
          <View style={[styles.empty, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="briefcase-outline" size={28} color={colors.textTertiary} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>No active trades</Text>
            <Text style={[styles.emptySub, { color: colors.textTertiary }]}>
              Save a strategy and execute to start managing
            </Text>
            <TouchableOpacity
              testID="seed-trade-btn"
              onPress={async () => {
                // create a demo trade from a saved strategy if any
                try {
                  const r = await api.get('/strategies');
                  if (r.data.length === 0) {
                    router.push('/strategy-builder');
                    return;
                  }
                  const s = r.data[0];
                  await api.post('/trades', {
                    strategy_id: s.id,
                    name: s.name,
                    symbol: s.symbol,
                    legs: s.legs,
                    underlying_price: s.underlying_price,
                    entry_price: s.underlying_price,
                    current_price: s.underlying_price,
                    status: 'active',
                    pnl: 0,
                  });
                  load();
                } catch (e) {
                  console.log(e);
                }
              }}
              style={[styles.emptyBtn, { backgroundColor: colors.gain }]}
            >
              <Text style={{ color: '#000', fontWeight: '800' }}>Execute first strategy</Text>
            </TouchableOpacity>
          </View>
        ) : (
          trades
            .filter((t) => t.status === 'active')
            .map((t) => {
              const adj = getAdjustment(t);
              const greeks = strategyGreeks(t.legs, t.current_price);
              const positive = t.pnl >= 0;
              return (
                <View
                  key={t.id}
                  testID={`trade-card-${t.id}`}
                  style={[styles.tradeCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <View style={styles.tradeHead}>
                    <View>
                      <Text style={[styles.tradeName, { color: colors.text }]}>{t.name}</Text>
                      <Text style={[styles.tradeSub, { color: colors.textSecondary }]}>
                        {t.symbol} • {t.legs.length} legs
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={[styles.tradePnl, { color: positive ? colors.gain : colors.loss }]}>
                        {fmt(t.pnl)}
                      </Text>
                      <Text style={[styles.tradeSub, { color: colors.textTertiary }]}>P&L</Text>
                    </View>
                  </View>

                  <View style={styles.priceRow}>
                    <View>
                      <Text style={[styles.priceLabel, { color: colors.textTertiary }]}>ENTRY</Text>
                      <Text style={[styles.priceVal, { color: colors.text }]}>${t.entry_price.toFixed(2)}</Text>
                    </View>
                    <View>
                      <Text style={[styles.priceLabel, { color: colors.textTertiary }]}>CURRENT</Text>
                      <Text style={[styles.priceVal, { color: colors.text }]}>${t.current_price.toFixed(2)}</Text>
                    </View>
                    <View>
                      <Text style={[styles.priceLabel, { color: colors.textTertiary }]}>DELTA</Text>
                      <Text style={[styles.priceVal, { color: colors.text }]}>{greeks.delta.toFixed(2)}</Text>
                    </View>
                    <View>
                      <Text style={[styles.priceLabel, { color: colors.textTertiary }]}>THETA</Text>
                      <Text style={[styles.priceVal, { color: colors.text }]}>{greeks.theta.toFixed(2)}</Text>
                    </View>
                  </View>

                  {adj && (
                    <View
                      style={[
                        styles.adjBox,
                        {
                          backgroundColor:
                            adj.urgency === 'high'
                              ? colors.lossSubtle
                              : adj.urgency === 'medium'
                              ? colors.warningSubtle
                              : colors.gainSubtle,
                          borderColor:
                            adj.urgency === 'high' ? colors.loss : adj.urgency === 'medium' ? colors.warning : colors.gain,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: adj.urgency === 'high' ? colors.loss : adj.urgency === 'medium' ? colors.warning : colors.gain,
                          fontWeight: '800',
                          fontSize: 11,
                          letterSpacing: 1,
                          marginBottom: 4,
                        }}
                      >
                        {adj.urgency.toUpperCase()} • {adj.title}
                      </Text>
                      <Text style={{ color: colors.text, fontSize: 12 }}>{adj.suggestion}</Text>
                    </View>
                  )}

                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                    <TouchableOpacity
                      testID={`whatif-btn-${t.id}`}
                      onPress={() => openWhatIf(t)}
                      style={[styles.actionBtn, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}
                    >
                      <Ionicons name="flask-outline" size={16} color={colors.text} />
                      <Text style={{ color: colors.text, fontWeight: '700' }}>What-If</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      testID={`close-trade-${t.id}`}
                      onPress={() => closeTrade(t)}
                      style={[styles.actionBtn, { backgroundColor: colors.lossSubtle, borderColor: colors.loss }]}
                    >
                      <Ionicons name="close-circle-outline" size={16} color={colors.loss} />
                      <Text style={{ color: colors.loss, fontWeight: '700' }}>Close</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })
        )}
      </ScrollView>

      {/* What-If modal */}
      <Modal visible={!!whatIfTrade} transparent animationType="slide" onRequestClose={() => setWhatIfTrade(null)}>
        <View style={styles.modalRoot}>
          <View style={[styles.modalSheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.modalHandle} />
            <Text style={[styles.modalTitle, { color: colors.text }]}>What-If Simulator</Text>
            {whatIfTrade && (
              <>
                <Text style={[styles.subtitle, { color: colors.textSecondary, marginBottom: 16 }]}>
                  {whatIfTrade.symbol} hypothetical price impact
                </Text>
                <View style={styles.priceTune}>
                  {[-10, -5, 0, 5, 10].map((delta) => {
                    const target = whatIfTrade.current_price * (1 + delta / 100);
                    return (
                      <TouchableOpacity
                        key={delta}
                        onPress={() => setWhatIfPrice(target)}
                        testID={`whatif-delta-${delta}`}
                        style={[
                          styles.priceChip,
                          {
                            backgroundColor:
                              Math.abs(whatIfPrice - target) < 0.01 ? colors.gain : colors.bgSecondary,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: Math.abs(whatIfPrice - target) < 0.01 ? '#000' : colors.text,
                            fontWeight: '800',
                            fontSize: 12,
                          }}
                        >
                          {delta > 0 ? '+' : ''}
                          {delta}%
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={[styles.whatIfStats, { backgroundColor: colors.bgSecondary }]}>
                  <View style={styles.whatIfRow}>
                    <Text style={{ color: colors.textTertiary }}>Hypothetical price</Text>
                    <Text style={{ color: colors.text, fontWeight: '800' }}>${whatIfPrice.toFixed(2)}</Text>
                  </View>
                  <View style={styles.whatIfRow}>
                    <Text style={{ color: colors.textTertiary }}>Projected P&L</Text>
                    <Text
                      style={{
                        color: strategyPnL(whatIfTrade.legs, whatIfPrice) >= 0 ? colors.gain : colors.loss,
                        fontWeight: '800',
                      }}
                    >
                      {fmt(strategyPnL(whatIfTrade.legs, whatIfPrice))}
                    </Text>
                  </View>
                  <View style={styles.whatIfRow}>
                    <Text style={{ color: colors.textTertiary }}>Δ Greeks</Text>
                    <Text style={{ color: colors.text }}>
                      Δ {strategyGreeks(whatIfTrade.legs, whatIfPrice).delta.toFixed(2)} • Γ{' '}
                      {strategyGreeks(whatIfTrade.legs, whatIfPrice).gamma.toFixed(4)} • Θ{' '}
                      {strategyGreeks(whatIfTrade.legs, whatIfPrice).theta.toFixed(2)}
                    </Text>
                  </View>
                  <View style={styles.whatIfRow}>
                    <Text style={{ color: colors.textTertiary }}>Breakeven(s)</Text>
                    <Text style={{ color: colors.warning, fontWeight: '700' }}>
                      {findBreakevens(whatIfTrade.legs, whatIfTrade.current_price)
                        .map((b) => `$${b.toFixed(2)}`)
                        .join(' / ') || '—'}
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  testID="whatif-close"
                  onPress={() => setWhatIfTrade(null)}
                  style={[styles.primary, { backgroundColor: colors.gain }]}
                >
                  <Text style={{ color: '#000', fontWeight: '800' }}>Done</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 },
  title: { fontSize: 28, fontWeight: '800' },
  subtitle: { fontSize: 13, marginTop: 4 },
  empty: { padding: 24, borderRadius: 16, borderWidth: 1, alignItems: 'center', marginTop: 16 },
  emptyTitle: { fontSize: 15, fontWeight: '700', marginTop: 8 },
  emptySub: { fontSize: 12, marginTop: 4, textAlign: 'center' },
  emptyBtn: { marginTop: 16, paddingHorizontal: 22, height: 46, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  tradeCard: { padding: 16, borderRadius: 16, borderWidth: 1, marginBottom: 14 },
  tradeHead: { flexDirection: 'row', justifyContent: 'space-between' },
  tradeName: { fontSize: 17, fontWeight: '800' },
  tradeSub: { fontSize: 12, marginTop: 2 },
  tradePnl: { fontSize: 18, fontWeight: '800' },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  priceLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  priceVal: { fontSize: 14, fontWeight: '700', marginTop: 4 },
  adjBox: { padding: 12, borderRadius: 12, borderWidth: 1, marginTop: 14 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 42,
    borderRadius: 999,
    gap: 6,
    borderWidth: 1,
  },
  modalRoot: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalSheet: { padding: 20, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, paddingBottom: 36 },
  modalHandle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#444', marginBottom: 16 },
  modalTitle: { fontSize: 20, fontWeight: '800' },
  priceTune: { flexDirection: 'row', gap: 8, justifyContent: 'space-between', marginBottom: 16 },
  priceChip: { flex: 1, height: 38, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  whatIfStats: { padding: 14, borderRadius: 14, gap: 12 },
  whatIfRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  primary: { height: 54, borderRadius: 999, alignItems: 'center', justifyContent: 'center', marginTop: 20 },
});
