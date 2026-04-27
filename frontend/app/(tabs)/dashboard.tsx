import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  TextInput,
  ActivityIndicator,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '../../src/contexts/AuthContext';
import { useTheme } from '../../src/contexts/ThemeContext';
import { api } from '../../src/lib/api';
import { getIndices, getQuotes, DEFAULT_WATCHLIST } from '../../src/lib/marketData';
import { MarketIndex, Quote } from '../../src/types';

interface WatchlistItem { id: string; symbol: string; }

export default function Dashboard() {
  const { user, logout } = useAuth();
  const { colors } = useTheme();
  const router = useRouter();
  const [indices, setIndices] = useState<MarketIndex[]>([]);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [addModal, setAddModal] = useState(false);
  const [newSymbol, setNewSymbol] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [idx, wl] = await Promise.all([getIndices(), api.get('/watchlist')]);
      setIndices(idx);
      let items: WatchlistItem[] = wl.data;
      if (items.length === 0) {
        // Seed defaults silently
        const seeded: WatchlistItem[] = [];
        for (const s of DEFAULT_WATCHLIST) {
          try {
            const r = await api.post('/watchlist', { symbol: s });
            seeded.push(r.data);
          } catch {}
        }
        items = seeded;
      }
      setWatchlist(items);
      const symbols = items.map((i) => i.symbol);
      if (symbols.length > 0) {
        const qs = await getQuotes(symbols);
        setQuotes(qs);
      } else {
        setQuotes([]);
      }
    } catch (e) {
      console.log('Dashboard load error', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const addSymbol = async () => {
    if (!newSymbol.trim()) return;
    try {
      await api.post('/watchlist', { symbol: newSymbol.trim() });
      setNewSymbol('');
      setAddModal(false);
      loadData();
    } catch (e: any) {
      console.log('add error', e?.response?.data);
    }
  };

  const removeSymbol = async (id: string) => {
    await api.delete(`/watchlist/${id}`);
    loadData();
  };

  const fmtPrice = (n: number) =>
    n >= 1000 ? n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : n.toFixed(2);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.gain} />}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={[styles.greet, { color: colors.textSecondary }]}>
              Welcome back
            </Text>
            <Text style={[styles.name, { color: colors.text }]}>
              {user?.name || 'Trader'}
            </Text>
          </View>
          <TouchableOpacity testID="logout-btn" onPress={logout} style={[styles.iconBtn, { backgroundColor: colors.surface }]}>
            <Ionicons name="log-out-outline" size={20} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Market indices */}
        <Text style={[styles.section, { color: colors.text }]}>Markets</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20 }}>
          {indices.map((idx) => {
            const positive = idx.changePercent >= 0;
            return (
              <View
                key={idx.symbol}
                testID={`index-card-${idx.symbol}`}
                style={[styles.indexCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <Text style={[styles.indexName, { color: colors.textSecondary }]}>{idx.name}</Text>
                <Text style={[styles.indexPrice, { color: colors.text }]}>
                  {fmtPrice(idx.price)}
                </Text>
                <View style={[styles.pill, { backgroundColor: positive ? colors.gainSubtle : colors.lossSubtle }]}>
                  <Text style={{ color: positive ? colors.gain : colors.loss, fontWeight: '700', fontSize: 12 }}>
                    {positive ? '+' : ''}
                    {idx.changePercent.toFixed(2)}%
                  </Text>
                </View>
              </View>
            );
          })}
        </ScrollView>

        {/* Quick Actions */}
        <Text style={[styles.section, { color: colors.text }]}>Quick Actions</Text>
        <View style={styles.actionsRow}>
          <ActionCard
            testID="action-builder"
            icon="construct-outline"
            label="Builder"
            color={colors.gain}
            onPress={() => router.push('/strategy-builder')}
          />
          <ActionCard
            testID="action-templates"
            icon="layers-outline"
            label="Templates"
            color={colors.info}
            onPress={() => router.push('/templates')}
          />
          <ActionCard
            testID="action-alerts"
            icon="notifications-outline"
            label="Alerts"
            color={colors.warning}
            onPress={() => router.push('/alerts')}
          />
          <ActionCard
            testID="action-analyze"
            icon="analytics-outline"
            label="Analyze"
            color={colors.loss}
            onPress={() => router.push('/(tabs)/analysis')}
          />
        </View>

        {/* Watchlist */}
        <View style={styles.watchHeader}>
          <Text style={[styles.section, { color: colors.text, marginTop: 0, marginBottom: 0 }]}>Watchlist</Text>
          <TouchableOpacity testID="add-symbol-btn" onPress={() => setAddModal(true)}>
            <Ionicons name="add-circle" size={26} color={colors.gain} />
          </TouchableOpacity>
        </View>

        {loading ? (
          <ActivityIndicator color={colors.gain} style={{ marginTop: 24 }} />
        ) : (
          <View style={{ paddingHorizontal: 20 }}>
            {quotes.map((q) => {
              const positive = q.changePercent >= 0;
              const item = watchlist.find((w) => w.symbol === q.symbol);
              return (
                <TouchableOpacity
                  key={q.symbol}
                  testID={`watchlist-item-${q.symbol}`}
                  onLongPress={() => item && removeSymbol(item.id)}
                  style={[styles.quoteRow, { borderBottomColor: colors.border }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.quoteSym, { color: colors.text }]}>{q.symbol}</Text>
                    <Text style={[styles.quoteName, { color: colors.textTertiary }]} numberOfLines={1}>
                      {q.name}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.quotePrice, { color: colors.text }]}>${fmtPrice(q.price)}</Text>
                    <Text style={{ color: positive ? colors.gain : colors.loss, fontWeight: '700', fontSize: 13 }}>
                      {positive ? '+' : ''}
                      {q.changePercent.toFixed(2)}%
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
            {quotes.length === 0 && (
              <Text style={{ color: colors.textTertiary, textAlign: 'center', marginTop: 16 }}>
                Tap + to add symbols
              </Text>
            )}
            <Text style={{ color: colors.textTertiary, fontSize: 11, textAlign: 'center', marginTop: 12 }}>
              Long-press a symbol to remove it
            </Text>
          </View>
        )}
      </ScrollView>

      {/* Add symbol modal */}
      <Modal visible={addModal} transparent animationType="fade" onRequestClose={() => setAddModal(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalRoot}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Add to watchlist</Text>
            <TextInput
              testID="add-symbol-input"
              value={newSymbol}
              onChangeText={(s) => setNewSymbol(s.toUpperCase())}
              autoCapitalize="characters"
              placeholder="AAPL, TSLA, NVDA…"
              placeholderTextColor={colors.textTertiary}
              style={[styles.modalInput, { backgroundColor: colors.bgSecondary, color: colors.text, borderColor: colors.border }]}
            />
            <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
              <TouchableOpacity
                testID="add-symbol-cancel"
                onPress={() => setAddModal(false)}
                style={[styles.modalBtn, { backgroundColor: colors.surfaceElevated }]}
              >
                <Text style={{ color: colors.text, fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="add-symbol-confirm"
                onPress={addSymbol}
                style={[styles.modalBtn, { backgroundColor: colors.gain }]}
              >
                <Text style={{ color: '#000', fontWeight: '800' }}>Add</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function ActionCard({
  icon,
  label,
  color,
  onPress,
  testID,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  color: string;
  onPress: () => void;
  testID: string;
}) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      testID={testID}
      activeOpacity={0.7}
      onPress={onPress}
      style={[styles.action, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      <View style={[styles.actionIcon, { backgroundColor: color + '22' }]}>
        <Ionicons name={icon} size={22} color={color} />
      </View>
      <Text style={[styles.actionLabel, { color: colors.text }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16 },
  greet: { fontSize: 13 },
  name: { fontSize: 24, fontWeight: '800', marginTop: 2 },
  iconBtn: { padding: 10, borderRadius: 999 },
  section: { fontSize: 16, fontWeight: '700', paddingHorizontal: 20, marginTop: 24, marginBottom: 12 },
  indexCard: { padding: 14, borderRadius: 16, marginRight: 10, minWidth: 130, borderWidth: 1 },
  indexName: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2, marginBottom: 6 },
  indexPrice: { fontSize: 18, fontWeight: '700', marginBottom: 8 },
  pill: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  actionsRow: { flexDirection: 'row', paddingHorizontal: 20, gap: 10 },
  action: { flex: 1, padding: 14, borderRadius: 16, alignItems: 'center', borderWidth: 1 },
  actionIcon: { width: 44, height: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  actionLabel: { fontSize: 12, fontWeight: '600' },
  watchHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginTop: 24, marginBottom: 12 },
  quoteRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  quoteSym: { fontSize: 16, fontWeight: '800', letterSpacing: 0.5 },
  quoteName: { fontSize: 11, marginTop: 2 },
  quotePrice: { fontSize: 16, fontWeight: '700' },
  modalRoot: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 24 },
  modalCard: { borderRadius: 20, padding: 20, borderWidth: 1 },
  modalTitle: { fontSize: 18, fontWeight: '800', marginBottom: 16 },
  modalInput: { height: 54, borderRadius: 12, paddingHorizontal: 16, fontSize: 16, borderWidth: 1 },
  modalBtn: { flex: 1, height: 50, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
});
