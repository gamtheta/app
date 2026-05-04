import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Switch,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { useTheme } from '../src/contexts/ThemeContext';
import { api } from '../src/lib/api';
import { PriceAlert } from '../src/types';
import { requestNotificationPermissions, fireLocalNotification, evaluateAlerts } from '../src/lib/notifications';
import { getQuotes } from '../src/lib/marketData';
import { getBackgroundStatus, isExpoGo } from '../src/lib/backgroundTasks';

export default function AlertsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [symbol, setSymbol] = useState('');
  const [target, setTarget] = useState('');
  const [direction, setDirection] = useState<'above' | 'below'>('above');
  const [debug, setDebug] = useState(false);
  const [debugInfo, setDebugInfo] = useState<Record<string, { price: number; distance: number; wouldFire: boolean; fetchedAt: string }>>({});

  const load = useCallback(async () => {
    try {
      const r = await api.get('/alerts');
      setAlerts(r.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
      checkAlerts();
    }, [load])
  );

  useEffect(() => {
    requestNotificationPermissions();
    load();
  }, [load]);

  const checkAlerts = async (): Promise<number> => {
    try {
      const r = await api.get('/alerts');
      const list = r.data as PriceAlert[];
      const symbols = Array.from(new Set(list.map((a) => a.symbol)));
      if (symbols.length === 0) return 0;
      const quotes = await getQuotes(symbols);
      const map: Record<string, any> = {};
      quotes.forEach((q) => (map[q.symbol] = q));

      // Populate debug map for every alert (even disabled/triggered)
      const now = new Date().toLocaleTimeString();
      const nextDebug: Record<string, { price: number; distance: number; wouldFire: boolean; fetchedAt: string }> = {};
      for (const a of list) {
        const q = map[a.symbol.toUpperCase()];
        const price = q?.price ?? 0;
        const distance = price - a.target_price;
        const wouldFire =
          price > 0 && (a.direction === 'above' ? price >= a.target_price : price <= a.target_price);
        nextDebug[a.id] = { price, distance, wouldFire, fetchedAt: now };
      }
      setDebugInfo(nextDebug);

      const evaluations = evaluateAlerts(list, map);
      let fired = 0;
      for (const ev of evaluations) {
        if (ev.triggered) {
          await api.put(`/alerts/${ev.alert.id}`, { ...ev.alert, triggered: true });
          await fireLocalNotification(
            `${ev.alert.symbol} hit $${ev.alert.target_price.toFixed(2)}`,
            `Current price: $${ev.currentPrice.toFixed(2)} (target ${ev.alert.direction})`,
            { alertId: ev.alert.id }
          );
          fired += 1;
        }
      }
      load();
      return fired;
    } catch (e) {
      console.log('check alerts error', e);
      return 0;
    }
  };

  const create = async () => {
    if (!symbol.trim() || !target.trim()) {
      Alert.alert('Symbol and target price required');
      return;
    }
    const tp = parseFloat(target);
    if (!Number.isFinite(tp) || tp <= 0) {
      Alert.alert('Enter a valid target price');
      return;
    }
    try {
      await api.post('/alerts', {
        symbol: symbol.toUpperCase().trim(),
        target_price: tp,
        direction,
        enabled: true,
      });
      setSymbol('');
      setTarget('');
      setDirection('above');
      setModal(false);
      load();
    } catch (e) {
      Alert.alert('Failed to create alert');
    }
  };

  const toggle = async (a: PriceAlert) => {
    await api.put(`/alerts/${a.id}`, { ...a, enabled: !a.enabled });
    load();
  };

  const remove = async (id: string) => {
    await api.delete(`/alerts/${id}`);
    load();
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} testID="alerts-back">
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>Price Alerts</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <TouchableOpacity
            testID="alerts-debug-toggle"
            onPress={() => {
              setDebug((d) => {
                if (!d) checkAlerts();
                return !d;
              });
            }}
            hitSlop={8}
          >
            <Ionicons
              name={debug ? 'bug' : 'bug-outline'}
              size={22}
              color={debug ? colors.gain : colors.textTertiary}
            />
          </TouchableOpacity>
          <TouchableOpacity testID="alerts-add-btn" onPress={() => setModal(true)}>
            <Ionicons name="add-circle" size={28} color={colors.gain} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        {loading ? (
          <ActivityIndicator color={colors.gain} style={{ marginTop: 24 }} />
        ) : alerts.length === 0 ? (
          <View style={[styles.empty, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="notifications-outline" size={28} color={colors.textTertiary} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>No alerts yet</Text>
            <Text style={[styles.emptySub, { color: colors.textTertiary }]}>
              Get notified when a symbol crosses your target
            </Text>
          </View>
        ) : (
          alerts.map((a) => {
            const dbg = debugInfo[a.id];
            return (
              <View
                key={a.id}
                testID={`alert-card-${a.id}`}
                style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.alertSym, { color: colors.text }]}>{a.symbol}</Text>
                    <Text style={[styles.alertSub, { color: colors.textSecondary }]}>
                      {a.direction === 'above' ? 'Notify when ≥ ' : 'Notify when ≤ '}${a.target_price.toFixed(2)}
                    </Text>
                    {a.triggered && (
                      <Text style={{ color: colors.warning, fontSize: 11, marginTop: 4, fontWeight: '700' }}>TRIGGERED</Text>
                    )}
                  </View>
                  <Switch
                    testID={`alert-toggle-${a.id}`}
                    value={a.enabled}
                    onValueChange={() => toggle(a)}
                    trackColor={{ false: '#444', true: colors.gain }}
                    thumbColor="#fff"
                  />
                  <TouchableOpacity testID={`alert-delete-${a.id}`} onPress={() => remove(a.id)} style={{ marginLeft: 10 }}>
                    <Ionicons name="trash-outline" size={18} color={colors.loss} />
                  </TouchableOpacity>
                </View>
                {debug && dbg && (
                  <View
                    testID={`alert-debug-${a.id}`}
                    style={[styles.debugBox, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}
                  >
                    <View style={styles.debugRow}>
                      <Text style={[styles.debugLabel, { color: colors.textTertiary }]}>Current</Text>
                      <Text style={[styles.debugValue, { color: colors.text }]}>
                        ${dbg.price.toFixed(2)}
                      </Text>
                    </View>
                    <View style={styles.debugRow}>
                      <Text style={[styles.debugLabel, { color: colors.textTertiary }]}>Distance</Text>
                      <Text
                        style={[
                          styles.debugValue,
                          { color: dbg.distance >= 0 ? colors.gain : colors.loss },
                        ]}
                      >
                        {dbg.distance >= 0 ? '+' : ''}{dbg.distance.toFixed(2)}
                      </Text>
                    </View>
                    <View style={styles.debugRow}>
                      <Text style={[styles.debugLabel, { color: colors.textTertiary }]}>Would fire</Text>
                      <Text
                        style={[
                          styles.debugValue,
                          { color: dbg.wouldFire ? colors.gain : colors.textSecondary },
                        ]}
                      >
                        {dbg.wouldFire ? 'YES' : 'no'}
                      </Text>
                    </View>
                    <View style={styles.debugRow}>
                      <Text style={[styles.debugLabel, { color: colors.textTertiary }]}>Fetched</Text>
                      <Text style={[styles.debugValue, { color: colors.textSecondary }]}>
                        {dbg.fetchedAt}
                      </Text>
                    </View>
                  </View>
                )}
              </View>
            );
          })
        )}

        <View style={styles.btnRow}>
          <TouchableOpacity
            testID="alerts-reeval-btn"
            onPress={async () => {
              const fired = await checkAlerts();
              if (fired === 0) {
                await fireLocalNotification(
                  'Alerts re-evaluated',
                  'No alerts triggered at current prices.',
                );
              }
            }}
            style={[styles.refreshBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Ionicons name="refresh-outline" size={16} color={colors.text} />
            <Text style={{ color: colors.text, fontWeight: '700' }}>Re-evaluate</Text>
          </TouchableOpacity>

          <TouchableOpacity
            testID="alerts-test-notif-btn"
            onPress={async () => {
              const ok = await requestNotificationPermissions();
              if (!ok) {
                Alert.alert(
                  'Notifications disabled',
                  'Enable notifications in system settings to receive price alerts.',
                );
                return;
              }
              await fireLocalNotification(
                'Test notification',
                'If you see this, price alerts will deliver on your device.',
                { test: true },
              );
            }}
            style={[styles.refreshBtn, { backgroundColor: colors.gain, borderColor: colors.gain }]}
          >
            <Ionicons name="notifications-outline" size={16} color="#000" />
            <Text style={{ color: '#000', fontWeight: '800' }}>Send Test</Text>
          </TouchableOpacity>
        </View>

        <Text style={[styles.hint, { color: colors.textTertiary }]}>
          {isExpoGo()
            ? 'Background checks unavailable in Expo Go. Local notifications still deliver when the app is open — tap "Re-evaluate" to check now. Background polling + remote push unlock on an EAS dev build.'
            : getBackgroundStatus() === 'registered'
            ? 'Background checks enabled — alerts will be re-evaluated automatically every ~15 minutes.'
            : 'Local notifications deliver when the app is open. Tap "Re-evaluate" to check now.'}
        </Text>
      </ScrollView>

      <Modal visible={modal} transparent animationType="slide" onRequestClose={() => setModal(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalRoot}>
          <View style={[styles.modalSheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.modalHandle} />
            <Text style={[styles.modalTitle, { color: colors.text }]}>New Price Alert</Text>

            <Text style={[styles.label, { color: colors.textTertiary, marginTop: 12 }]}>SYMBOL</Text>
            <TextInput
              testID="alert-symbol-input"
              value={symbol}
              onChangeText={(s) => setSymbol(s.toUpperCase())}
              autoCapitalize="characters"
              placeholder="AAPL"
              placeholderTextColor={colors.textTertiary}
              style={[styles.input, { backgroundColor: colors.bgSecondary, color: colors.text, borderColor: colors.border }]}
            />

            <Text style={[styles.label, { color: colors.textTertiary, marginTop: 12 }]}>TARGET PRICE</Text>
            <TextInput
              testID="alert-target-input"
              value={target}
              onChangeText={setTarget}
              keyboardType="decimal-pad"
              placeholder="200.00"
              placeholderTextColor={colors.textTertiary}
              style={[styles.input, { backgroundColor: colors.bgSecondary, color: colors.text, borderColor: colors.border }]}
            />

            <Text style={[styles.label, { color: colors.textTertiary, marginTop: 12 }]}>DIRECTION</Text>
            <View style={[styles.segmented, { backgroundColor: colors.bgSecondary, borderColor: colors.border }]}>
              {(['above', 'below'] as const).map((d) => (
                <TouchableOpacity
                  key={d}
                  testID={`alert-direction-${d}`}
                  onPress={() => setDirection(d)}
                  style={[
                    styles.segItem,
                    { backgroundColor: direction === d ? (d === 'above' ? colors.gain : colors.loss) : 'transparent' },
                  ]}
                >
                  <Text style={{ color: direction === d ? '#000' : colors.text, fontWeight: '800' }}>
                    {d.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 24 }}>
              <TouchableOpacity onPress={() => setModal(false)} style={[styles.modalBtn, { backgroundColor: colors.surfaceElevated }]} testID="alert-cancel">
                <Text style={{ color: colors.text, fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={create} style={[styles.modalBtn, { backgroundColor: colors.gain }]} testID="alert-confirm">
                <Text style={{ color: '#000', fontWeight: '800' }}>Create Alert</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  title: { fontSize: 18, fontWeight: '800' },
  empty: { padding: 24, borderRadius: 16, borderWidth: 1, alignItems: 'center', marginTop: 16 },
  emptyTitle: { fontSize: 15, fontWeight: '700', marginTop: 8 },
  emptySub: { fontSize: 12, marginTop: 4, textAlign: 'center' },
  card: { padding: 14, borderRadius: 14, borderWidth: 1, marginBottom: 10 },
  alertSym: { fontSize: 16, fontWeight: '800' },
  alertSub: { fontSize: 12, marginTop: 4 },
  debugBox: {
    marginTop: 10,
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    gap: 4,
  },
  debugRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  debugLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  debugValue: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  refreshBtn: {
    flex: 1,
    marginTop: 0,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  hint: {
    marginTop: 14,
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 16,
  },
  modalRoot: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalSheet: { padding: 20, paddingBottom: 36, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1 },
  modalHandle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#444', marginBottom: 14 },
  modalTitle: { fontSize: 20, fontWeight: '800' },
  label: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2, marginBottom: 6 },
  input: { height: 50, borderRadius: 12, paddingHorizontal: 14, fontSize: 15, borderWidth: 1 },
  segmented: { flexDirection: 'row', borderRadius: 999, padding: 3, borderWidth: 1 },
  segItem: { flex: 1, paddingVertical: 10, borderRadius: 999, alignItems: 'center' },
  modalBtn: { flex: 1, height: 50, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
});
