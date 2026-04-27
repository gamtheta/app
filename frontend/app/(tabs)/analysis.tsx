import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../src/contexts/ThemeContext';
import { api } from '../../src/lib/api';
import { Strategy } from '../../src/types';
import { strategyGreeks, probabilityOfProfit } from '../../src/lib/optionsMath';
import PayoffDiagram from '../../src/components/PayoffDiagram';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

export default function AnalysisScreen() {
  const { colors } = useTheme();
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const r = await api.get('/strategies');
      setStrategies(r.data);
      if (r.data.length > 0 && !selectedId) setSelectedId(r.data[0].id);
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );
  useEffect(() => {
    load();
  }, [load]);

  const selected = strategies.find((s) => s.id === selectedId);
  const greeks = selected ? strategyGreeks(selected.legs, selected.underlying_price) : null;
  const pop = selected ? probabilityOfProfit(selected.legs, selected.underlying_price) : 0;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Analysis</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
        {/* Strategy selector */}
        <Text style={[styles.label, { color: colors.textTertiary }]}>SELECT STRATEGY</Text>
        {loading ? (
          <ActivityIndicator color={colors.gain} style={{ marginTop: 12 }} />
        ) : strategies.length === 0 ? (
          <View style={[styles.empty, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="analytics-outline" size={28} color={colors.textTertiary} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>No strategies yet</Text>
            <Text style={[styles.emptySub, { color: colors.textTertiary }]}>
              Save one from the builder to analyze
            </Text>
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
            {strategies.map((s) => (
              <TouchableOpacity
                key={s.id}
                testID={`select-strategy-${s.id}`}
                onPress={() => setSelectedId(s.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selectedId === s.id ? colors.gain : colors.surface,
                    borderColor: selectedId === s.id ? colors.gain : colors.border,
                  },
                ]}
              >
                <Text style={{ color: selectedId === s.id ? '#000' : colors.text, fontWeight: '700' }}>
                  {s.symbol} • {s.name}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {selected && greeks && (
          <>
            {/* Payoff */}
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>Payoff at expiration</Text>
              <Text style={[styles.cardSub, { color: colors.textTertiary }]}>
                {selected.symbol} @ ${selected.underlying_price.toFixed(2)}
              </Text>
              <View style={{ alignItems: 'center', marginTop: 12 }}>
                <PayoffDiagram legs={selected.legs} underlyingPrice={selected.underlying_price} width={320} height={200} />
              </View>
            </View>

            {/* Greeks 2x2 */}
            <Text style={[styles.section, { color: colors.text }]}>Greeks</Text>
            <View style={styles.greekGrid}>
              <GreekCell label="Delta" value={greeks.delta.toFixed(2)} hint="Directional exposure" colors={colors} />
              <GreekCell label="Gamma" value={greeks.gamma.toFixed(4)} hint="Δ acceleration" colors={colors} />
              <GreekCell label="Theta" value={greeks.theta.toFixed(2)} hint="Daily time decay" colors={colors} />
              <GreekCell label="Vega" value={greeks.vega.toFixed(2)} hint="IV sensitivity" colors={colors} />
            </View>

            {/* PoP */}
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, marginTop: 16 }]}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>Probability of Profit</Text>
              <View style={styles.popRow}>
                <Text style={[styles.popValue, { color: pop >= 0.5 ? colors.gain : colors.warning }]}>
                  {(pop * 100).toFixed(1)}%
                </Text>
                <View style={[styles.popBar, { backgroundColor: colors.bgSecondary }]}>
                  <View
                    style={[
                      styles.popFill,
                      { width: `${Math.min(100, pop * 100)}%`, backgroundColor: pop >= 0.5 ? colors.gain : colors.warning },
                    ]}
                  />
                </View>
              </View>
              <Text style={[styles.cardSub, { color: colors.textTertiary, marginTop: 8 }]}>
                Monte Carlo simulation (2000 paths) using log-normal returns
              </Text>
            </View>

            {/* Legs detail */}
            <Text style={[styles.section, { color: colors.text }]}>Legs</Text>
            {selected.legs.map((leg, i) => (
              <View
                key={i}
                style={[styles.legRow, { backgroundColor: colors.surface, borderColor: colors.border }]}
                testID={`analysis-leg-${i}`}
              >
                <View
                  style={[
                    styles.legAction,
                    {
                      backgroundColor: leg.action === 'buy' ? colors.gainSubtle : colors.lossSubtle,
                    },
                  ]}
                >
                  <Text style={{ color: leg.action === 'buy' ? colors.gain : colors.loss, fontWeight: '800', fontSize: 11 }}>
                    {leg.action.toUpperCase()}
                  </Text>
                </View>
                <Text style={[styles.legText, { color: colors.text }]}>
                  {leg.quantity}x {leg.type.toUpperCase()} ${leg.strike} @ ${leg.premium.toFixed(2)}
                </Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function GreekCell({
  label,
  value,
  hint,
  colors,
}: {
  label: string;
  value: string;
  hint: string;
  colors: any;
}) {
  return (
    <View testID={`greek-${label.toLowerCase()}`} style={[styles.greekCell, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.greekLabel, { color: colors.textTertiary }]}>{label.toUpperCase()}</Text>
      <Text style={[styles.greekValue, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.greekHint, { color: colors.textTertiary }]}>{hint}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 },
  title: { fontSize: 28, fontWeight: '800' },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 1.4 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, marginRight: 8, borderWidth: 1 },
  card: { padding: 16, borderRadius: 16, borderWidth: 1, marginTop: 16 },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  cardSub: { fontSize: 12, marginTop: 4 },
  section: { fontSize: 14, fontWeight: '800', marginTop: 24, marginBottom: 12, letterSpacing: 0.5 },
  greekGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  greekCell: { width: '48%', padding: 14, borderRadius: 14, borderWidth: 1 },
  greekLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  greekValue: { fontSize: 22, fontWeight: '800', marginVertical: 6 },
  greekHint: { fontSize: 10 },
  popRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  popValue: { fontSize: 24, fontWeight: '800', minWidth: 80 },
  popBar: { flex: 1, height: 8, borderRadius: 999, overflow: 'hidden' },
  popFill: { height: '100%' },
  legRow: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 12, borderWidth: 1, marginBottom: 8 },
  legAction: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, marginRight: 12 },
  legText: { fontSize: 14, fontWeight: '600' },
  empty: { padding: 24, borderRadius: 16, borderWidth: 1, alignItems: 'center', marginTop: 16 },
  emptyTitle: { fontSize: 15, fontWeight: '700', marginTop: 8 },
  emptySub: { fontSize: 12, marginTop: 4 },
});
