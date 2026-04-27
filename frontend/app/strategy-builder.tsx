import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useTheme } from '../src/contexts/ThemeContext';
import { useAuth } from '../src/contexts/AuthContext';
import { api } from '../src/lib/api';
import { getOptionChain } from '../src/lib/marketData';
import { OptionLeg, OptionContract } from '../src/types';
import { getTemplate } from '../src/lib/strategyTemplates';
import PayoffDiagram from '../src/components/PayoffDiagram';

export default function StrategyBuilder() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const { template } = useLocalSearchParams<{ template?: string }>();

  const [symbol, setSymbol] = useState('AAPL');
  const [chain, setChain] = useState<{ underlying: number; calls: OptionContract[]; puts: OptionContract[]; expiration: string } | null>(null);
  const [legs, setLegs] = useState<OptionLeg[]>([]);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [side, setSide] = useState<'call' | 'put'>('call');
  const [saving, setSaving] = useState(false);

  const expirationDays = user?.preferences?.default_expiration_days ?? 30;

  const loadChain = async (sym: string) => {
    setLoading(true);
    try {
      const c = await getOptionChain(sym, expirationDays);
      setChain(c);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadChain(symbol);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-apply template if passed
  useEffect(() => {
    if (!chain || !template) return;
    const t = getTemplate(template);
    if (!t) return;
    const built = t.build(chain.underlying, chain.expiration);
    setLegs(built);
    setName(t.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chain, template]);

  const addLeg = (contract: OptionContract, action: 'buy' | 'sell') => {
    const premium = action === 'buy' ? contract.ask : contract.bid;
    setLegs((prev) => [
      ...prev,
      {
        type: contract.type,
        action,
        strike: contract.strike,
        premium: Number(premium.toFixed(2)),
        expiration: contract.expiration,
        quantity: 1,
      },
    ]);
  };

  const removeLeg = (i: number) => setLegs((prev) => prev.filter((_, idx) => idx !== i));

  const submitSearch = () => loadChain(symbol.toUpperCase());

  const save = async () => {
    if (!chain || legs.length === 0) {
      Alert.alert('Add at least one leg first');
      return;
    }
    if (!name.trim()) {
      Alert.alert('Name your strategy');
      return;
    }
    setSaving(true);
    try {
      await api.post('/strategies', {
        name: name.trim(),
        symbol: symbol.toUpperCase(),
        template: template || null,
        legs,
        underlying_price: chain.underlying,
        notes: '',
      });
      router.replace('/(tabs)/strategies');
    } catch (e) {
      Alert.alert('Save failed');
    } finally {
      setSaving(false);
    }
  };

  const contracts = useMemo(() => (chain ? (side === 'call' ? chain.calls : chain.puts) : []), [chain, side]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity testID="builder-back" onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>Strategy Builder</Text>
        <View style={{ width: 26 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
        {/* Search */}
        <View style={[styles.searchRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ionicons name="search-outline" size={18} color={colors.textTertiary} />
          <TextInput
            testID="builder-symbol-input"
            value={symbol}
            onChangeText={(s) => setSymbol(s.toUpperCase())}
            onSubmitEditing={submitSearch}
            autoCapitalize="characters"
            placeholder="Search symbol"
            placeholderTextColor={colors.textTertiary}
            style={{ flex: 1, color: colors.text, fontWeight: '700', fontSize: 16 }}
          />
          <TouchableOpacity testID="builder-search-btn" onPress={submitSearch}>
            <Text style={{ color: colors.gain, fontWeight: '800' }}>Load</Text>
          </TouchableOpacity>
        </View>

        {chain && (
          <View style={styles.underlyingRow}>
            <Text style={[styles.underSym, { color: colors.text }]}>{symbol}</Text>
            <Text style={[styles.underPx, { color: colors.text }]}>${chain.underlying.toFixed(2)}</Text>
            <Text style={{ color: colors.textTertiary }}>Exp: {chain.expiration}</Text>
          </View>
        )}

        {/* Calls/Puts switch */}
        <View style={[styles.segmented, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {(['call', 'put'] as const).map((s) => (
            <TouchableOpacity
              key={s}
              testID={`segment-${s}`}
              onPress={() => setSide(s)}
              style={[
                styles.segItem,
                { backgroundColor: side === s ? (s === 'call' ? colors.gain : colors.loss) : 'transparent' },
              ]}
            >
              <Text style={{ color: side === s ? '#000' : colors.text, fontWeight: '800' }}>{s.toUpperCase()}S</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Option chain */}
        <View style={[styles.chainHeader, { borderColor: colors.border }]}>
          <Text style={[styles.chainLabel, { color: colors.textTertiary, flex: 1 }]}>STRIKE</Text>
          <Text style={[styles.chainLabel, { color: colors.textTertiary, width: 55, textAlign: 'right' }]}>BID</Text>
          <Text style={[styles.chainLabel, { color: colors.textTertiary, width: 55, textAlign: 'right' }]}>ASK</Text>
          <Text style={[styles.chainLabel, { color: colors.textTertiary, width: 50, textAlign: 'right' }]}>Δ</Text>
          <View style={{ width: 84 }} />
        </View>
        {loading ? (
          <ActivityIndicator color={colors.gain} style={{ marginTop: 16 }} />
        ) : (
          contracts.map((c) => {
            const atm = chain && Math.abs(c.strike - chain.underlying) < (chain.underlying * 0.025);
            return (
              <View
                key={`${c.type}-${c.strike}`}
                style={[styles.chainRow, { backgroundColor: atm ? colors.bgSecondary : 'transparent', borderColor: colors.border }]}
              >
                <Text style={[styles.chainCellStrike, { color: colors.text, flex: 1 }]}>${c.strike.toFixed(2)}</Text>
                <Text style={{ color: colors.text, width: 55, textAlign: 'right' }}>{c.bid.toFixed(2)}</Text>
                <Text style={{ color: colors.text, width: 55, textAlign: 'right' }}>{c.ask.toFixed(2)}</Text>
                <Text style={{ color: colors.textSecondary, width: 50, textAlign: 'right' }}>{c.delta.toFixed(2)}</Text>
                <View style={{ flexDirection: 'row', gap: 4, marginLeft: 8 }}>
                  <TouchableOpacity
                    testID={`buy-${c.type}-${c.strike}`}
                    onPress={() => addLeg(c, 'buy')}
                    style={[styles.miniBtn, { backgroundColor: colors.gainSubtle }]}
                  >
                    <Text style={{ color: colors.gain, fontWeight: '800', fontSize: 11 }}>B</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    testID={`sell-${c.type}-${c.strike}`}
                    onPress={() => addLeg(c, 'sell')}
                    style={[styles.miniBtn, { backgroundColor: colors.lossSubtle }]}
                  >
                    <Text style={{ color: colors.loss, fontWeight: '800', fontSize: 11 }}>S</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}

        {/* Legs panel */}
        {legs.length > 0 && chain && (
          <>
            <Text style={[styles.section, { color: colors.text }]}>Legs ({legs.length})</Text>
            {legs.map((l, i) => (
              <View
                key={i}
                style={[styles.legRow, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Text
                  style={{
                    color: l.action === 'buy' ? colors.gain : colors.loss,
                    fontWeight: '800',
                    width: 32,
                  }}
                >
                  {l.action === 'buy' ? '+' : '−'}
                </Text>
                <Text style={{ color: colors.text, fontWeight: '700', flex: 1 }}>
                  {l.type.toUpperCase()} ${l.strike} @ ${l.premium.toFixed(2)}
                </Text>
                <TouchableOpacity testID={`remove-leg-${i}`} onPress={() => removeLeg(i)}>
                  <Ionicons name="trash-outline" size={18} color={colors.loss} />
                </TouchableOpacity>
              </View>
            ))}

            <View style={[styles.payoffCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.section, { color: colors.text, marginTop: 0, marginBottom: 8 }]}>Payoff Preview</Text>
              <View style={{ alignItems: 'center' }}>
                <PayoffDiagram legs={legs} underlyingPrice={chain.underlying} width={300} height={180} />
              </View>
            </View>

            <Text style={[styles.label, { color: colors.textTertiary, marginTop: 16 }]}>STRATEGY NAME</Text>
            <TextInput
              testID="strategy-name-input"
              value={name}
              onChangeText={setName}
              placeholder="My Bull Spread"
              placeholderTextColor={colors.textTertiary}
              style={[styles.nameInput, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]}
            />

            <TouchableOpacity
              testID="save-strategy-btn"
              disabled={saving}
              onPress={save}
              style={[styles.saveBtn, { backgroundColor: colors.gain }]}
            >
              {saving ? <ActivityIndicator color="#000" /> : <Text style={{ color: '#000', fontWeight: '800' }}>Save Strategy</Text>}
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  title: { fontSize: 18, fontWeight: '800' },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 50,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  underlyingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 },
  underSym: { fontSize: 18, fontWeight: '900', letterSpacing: 1 },
  underPx: { fontSize: 18, fontWeight: '700' },
  segmented: { flexDirection: 'row', borderRadius: 999, padding: 3, marginTop: 16, borderWidth: 1 },
  segItem: { flex: 1, paddingVertical: 8, borderRadius: 999, alignItems: 'center' },
  chainHeader: { flexDirection: 'row', paddingVertical: 8, marginTop: 12, borderBottomWidth: 1 },
  chainLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  chainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  chainCellStrike: { fontWeight: '800' },
  miniBtn: { width: 28, height: 28, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  section: { fontSize: 14, fontWeight: '800', marginTop: 24, marginBottom: 12, letterSpacing: 0.5 },
  legRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  payoffCard: { padding: 14, borderRadius: 16, borderWidth: 1, marginTop: 16 },
  label: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  nameInput: {
    height: 50,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 15,
    borderWidth: 1,
    marginTop: 8,
  },
  saveBtn: { height: 56, borderRadius: 999, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
});
