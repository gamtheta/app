import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTheme } from '../src/contexts/ThemeContext';
import { STRATEGY_TEMPLATES } from '../src/lib/strategyTemplates';

const ICONS: Record<string, keyof typeof import('@expo/vector-icons/Ionicons').glyphMap> = {
  covered_call: 'shield-half-outline',
  protective_put: 'umbrella-outline',
  iron_condor: 'fitness-outline',
  bull_call_spread: 'trending-up-outline',
  bear_put_spread: 'trending-down-outline',
  straddle: 'swap-vertical-outline',
  iron_butterfly: 'flower-outline',
};

export default function TemplatesScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} testID="templates-back">
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>Strategy Templates</Text>
        <View style={{ width: 26 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          7 ready-to-deploy plays. Tap one to launch the builder pre-configured.
        </Text>

        {STRATEGY_TEMPLATES.map((t) => (
          <TouchableOpacity
            key={t.id}
            testID={`template-card-${t.id}`}
            onPress={() => router.push({ pathname: '/strategy-builder', params: { template: t.id } })}
            style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <View
              style={[
                styles.iconWrap,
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
              <Ionicons
                name={ICONS[t.id] || 'options-outline'}
                size={22}
                color={
                  t.outlook === 'bullish'
                    ? colors.gain
                    : t.outlook === 'bearish'
                    ? colors.loss
                    : t.outlook === 'volatile'
                    ? colors.warning
                    : colors.info
                }
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>{t.name}</Text>
              <Text style={[styles.cardDesc, { color: colors.textSecondary }]} numberOfLines={2}>
                {t.description}
              </Text>
              <View style={styles.tagsRow}>
                <View style={[styles.tag, { backgroundColor: colors.bgSecondary }]}>
                  <Text style={{ color: colors.textTertiary, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 }}>
                    {t.outlook.toUpperCase()}
                  </Text>
                </View>
                <View style={[styles.tag, { backgroundColor: colors.bgSecondary }]}>
                  <Text style={{ color: colors.textTertiary, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 }}>
                    RISK: {t.risk.toUpperCase()}
                  </Text>
                </View>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textTertiary} />
          </TouchableOpacity>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  title: { fontSize: 18, fontWeight: '800' },
  subtitle: { fontSize: 13, marginBottom: 16 },
  card: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 16, borderWidth: 1, marginBottom: 10, gap: 12 },
  iconWrap: { width: 44, height: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  cardDesc: { fontSize: 12, marginTop: 4, lineHeight: 16 },
  tagsRow: { flexDirection: 'row', gap: 6, marginTop: 8 },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
});
