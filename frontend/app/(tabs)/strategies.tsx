import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTheme } from '../../src/contexts/ThemeContext';
import { api } from '../../src/lib/api';
import { Strategy } from '../../src/types';
import { STRATEGY_TEMPLATES } from '../../src/lib/strategyTemplates';

export default function Strategies() {
  const { colors } = useTheme();
  const router = useRouter();
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api.get('/strategies');
      setStrategies(r.data);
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

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const deleteStrategy = async (id: string) => {
    await api.delete(`/strategies/${id}`);
    load();
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>Strategies</Text>
        <TouchableOpacity
          testID="new-strategy-btn"
          onPress={() => router.push('/strategy-builder')}
          style={[styles.newBtn, { backgroundColor: colors.gain }]}
        >
          <Ionicons name="add" size={20} color="#000" />
          <Text style={styles.newBtnText}>New</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.gain} />}
      >
        {/* Templates */}
        <Text style={[styles.section, { color: colors.text }]}>Templates</Text>
        <Text style={[styles.subtle, { color: colors.textTertiary }]}>
          Pre-built strategies — tap to launch the builder
        </Text>
        <View style={styles.templateGrid}>
          {STRATEGY_TEMPLATES.map((t) => (
            <TouchableOpacity
              key={t.id}
              testID={`template-${t.id}`}
              onPress={() => router.push({ pathname: '/strategy-builder', params: { template: t.id } })}
              style={[styles.templateCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <View
                style={[
                  styles.templateBadge,
                  {
                    backgroundColor:
                      t.outlook === 'bullish'
                        ? colors.gainSubtle
                        : t.outlook === 'bearish'
                        ? colors.lossSubtle
                        : t.outlook === 'volatile'
                        ? colors.warningSubtle
                        : colors.infoSubtle,
                  },
                ]}
              >
                <Text
                  style={{
                    color:
                      t.outlook === 'bullish'
                        ? colors.gain
                        : t.outlook === 'bearish'
                        ? colors.loss
                        : t.outlook === 'volatile'
                        ? colors.warning
                        : colors.info,
                    fontWeight: '800',
                    fontSize: 10,
                    letterSpacing: 1,
                  }}
                >
                  {t.outlook.toUpperCase()}
                </Text>
              </View>
              <Text style={[styles.templateName, { color: colors.text }]}>{t.name}</Text>
              <Text style={[styles.templateDesc, { color: colors.textSecondary }]} numberOfLines={2}>
                {t.description}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Saved Strategies */}
        <Text style={[styles.section, { color: colors.text, marginTop: 28 }]}>Saved Strategies</Text>
        {loading ? (
          <ActivityIndicator color={colors.gain} style={{ marginTop: 24 }} />
        ) : strategies.length === 0 ? (
          <View style={[styles.empty, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="bookmark-outline" size={28} color={colors.textTertiary} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>No saved strategies</Text>
            <Text style={[styles.emptyText, { color: colors.textTertiary }]}>
              Build one from a template or from scratch
            </Text>
          </View>
        ) : (
          strategies.map((s) => (
            <TouchableOpacity
              key={s.id}
              testID={`strategy-card-${s.id}`}
              onPress={() => router.push({ pathname: '/strategy-detail', params: { id: s.id } })}
              onLongPress={() => deleteStrategy(s.id)}
              style={[styles.savedCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.savedName, { color: colors.text }]}>{s.name}</Text>
                <Text style={[styles.savedSub, { color: colors.textSecondary }]}>
                  {s.symbol} • {s.legs.length} leg{s.legs.length === 1 ? '' : 's'} • ${s.underlying_price.toFixed(2)}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textTertiary} />
            </TouchableOpacity>
          ))
        )}
        {strategies.length > 0 && (
          <Text style={{ color: colors.textTertiary, fontSize: 11, textAlign: 'center', marginTop: 12 }}>
            Long-press a card to delete
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
  },
  title: { fontSize: 28, fontWeight: '800' },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
  },
  newBtnText: { color: '#000', fontWeight: '800' },
  section: { fontSize: 16, fontWeight: '700' },
  subtle: { fontSize: 12, marginTop: 4, marginBottom: 14 },
  templateGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  templateCard: { width: '48%', padding: 14, borderRadius: 16, borderWidth: 1, minHeight: 130 },
  templateBadge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, marginBottom: 10 },
  templateName: { fontSize: 15, fontWeight: '800', marginBottom: 6 },
  templateDesc: { fontSize: 11, lineHeight: 15 },
  savedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 16,
    marginTop: 10,
    borderWidth: 1,
  },
  savedName: { fontSize: 16, fontWeight: '700', marginBottom: 4 },
  savedSub: { fontSize: 12 },
  empty: { padding: 24, borderRadius: 16, borderWidth: 1, alignItems: 'center', marginTop: 16 },
  emptyTitle: { fontSize: 15, fontWeight: '700', marginTop: 8 },
  emptyText: { fontSize: 12, marginTop: 4 },
});
