import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useTheme } from '../src/contexts/ThemeContext';
import { api } from '../src/lib/api';
import { Strategy } from '../src/types';
import PayoffDiagram from '../src/components/PayoffDiagram';
import { strategyGreeks, probabilityOfProfit, findBreakevens, maxProfitLoss } from '../src/lib/optionsMath';

export default function StrategyDetail() {
  const { colors } = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [strategy, setStrategy] = useState<Strategy | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const r = await api.get(`/strategies/${id}`);
        setStrategy(r.data);
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  const execute = async () => {
    if (!strategy) return;
    try {
      await api.post('/trades', {
        strategy_id: strategy.id,
        name: strategy.name,
        symbol: strategy.symbol,
        legs: strategy.legs,
        underlying_price: strategy.underlying_price,
        entry_price: strategy.underlying_price,
        current_price: strategy.underlying_price,
        status: 'active',
        pnl: 0,
      });
      Alert.alert('Trade opened', 'Track it under Manage');
      router.replace('/(tabs)/manage');
    } catch (e) {
      Alert.alert('Failed to open trade');
    }
  };

  if (loading || !strategy) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.gain} style={{ marginTop: 60 }} />
      </SafeAreaView>
    );
  }

  const greeks = strategyGreeks(strategy.legs, strategy.underlying_price);
  const pop = probabilityOfProfit(strategy.legs, strategy.underlying_price);
  const breakevens = findBreakevens(strategy.legs, strategy.underlying_price);
  const { maxProfit, maxLoss } = maxProfitLoss(strategy.legs, strategy.underlying_price);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} testID="detail-back">
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
          {strategy.name}
        </Text>
        <View style={{ width: 26 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        <Text style={[styles.symbol, { color: colors.text }]}>
          {strategy.symbol} <Text style={{ color: colors.textTertiary, fontSize: 16 }}>${strategy.underlying_price.toFixed(2)}</Text>
        </Text>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Payoff at Expiration</Text>
          <View style={{ alignItems: 'center', marginTop: 8 }}>
            <PayoffDiagram legs={strategy.legs} underlyingPrice={strategy.underlying_price} width={320} height={200} />
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, marginTop: 12 }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Risk Metrics</Text>
          <Row label="Max Profit" value={maxProfit > 1e6 ? 'Unlimited' : `$${maxProfit.toFixed(0)}`} color={colors.gain} colors={colors} />
          <Row label="Max Loss" value={maxLoss < -1e6 ? 'Unlimited' : `$${maxLoss.toFixed(0)}`} color={colors.loss} colors={colors} />
          <Row label="Breakeven(s)" value={breakevens.map((b) => `$${b.toFixed(2)}`).join(' / ') || '—'} color={colors.warning} colors={colors} />
          <Row label="Probability of Profit" value={`${(pop * 100).toFixed(1)}%`} color={pop >= 0.5 ? colors.gain : colors.warning} colors={colors} />
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, marginTop: 12 }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Greeks</Text>
          <Row label="Δ Delta" value={greeks.delta.toFixed(2)} color={colors.text} colors={colors} />
          <Row label="Γ Gamma" value={greeks.gamma.toFixed(4)} color={colors.text} colors={colors} />
          <Row label="Θ Theta" value={greeks.theta.toFixed(2)} color={colors.text} colors={colors} />
          <Row label="ν Vega" value={greeks.vega.toFixed(2)} color={colors.text} colors={colors} />
        </View>

        <Text style={[styles.section, { color: colors.text }]}>Legs</Text>
        {strategy.legs.map((leg, i) => (
          <View key={i} style={[styles.legRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.legAction, { backgroundColor: leg.action === 'buy' ? colors.gainSubtle : colors.lossSubtle }]}>
              <Text style={{ color: leg.action === 'buy' ? colors.gain : colors.loss, fontWeight: '800', fontSize: 11 }}>
                {leg.action.toUpperCase()}
              </Text>
            </View>
            <Text style={{ color: colors.text, flex: 1, fontWeight: '600' }}>
              {leg.quantity}x {leg.type.toUpperCase()} ${leg.strike} @ ${leg.premium.toFixed(2)}
            </Text>
            <Text style={{ color: colors.textTertiary, fontSize: 11 }}>{leg.expiration}</Text>
          </View>
        ))}

        <TouchableOpacity testID="execute-trade-btn" onPress={execute} style={[styles.executeBtn, { backgroundColor: colors.gain }]}>
          <Ionicons name="play" size={18} color="#000" />
          <Text style={{ color: '#000', fontWeight: '800' }}>Execute Trade</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ label, value, color, colors }: { label: string; value: string; color: string; colors: any }) {
  return (
    <View style={styles.row}>
      <Text style={{ color: colors.textTertiary }}>{label}</Text>
      <Text style={{ color, fontWeight: '700' }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  title: { fontSize: 16, fontWeight: '800', flex: 1, textAlign: 'center' },
  symbol: { fontSize: 26, fontWeight: '900', letterSpacing: 1, marginBottom: 16 },
  card: { padding: 16, borderRadius: 16, borderWidth: 1 },
  cardTitle: { fontSize: 15, fontWeight: '800', marginBottom: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 },
  section: { fontSize: 14, fontWeight: '800', marginTop: 24, marginBottom: 12, letterSpacing: 0.5 },
  legRow: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 12, borderWidth: 1, marginBottom: 8, gap: 10 },
  legAction: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  executeBtn: {
    height: 56,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    marginTop: 24,
  },
});
