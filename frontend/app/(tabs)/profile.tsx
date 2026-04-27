import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '../../src/contexts/AuthContext';
import { useTheme } from '../../src/contexts/ThemeContext';

const EXPIRATIONS = [7, 14, 30, 45, 60, 90];
const RISKS: ('low' | 'moderate' | 'high')[] = ['low', 'moderate', 'high'];

export default function Profile() {
  const { user, logout, updatePreferences } = useAuth();
  const { colors, mode, toggle } = useTheme();
  const router = useRouter();
  const prefs = user?.preferences || {};

  const update = async (patch: any) => {
    try {
      await updatePreferences(patch);
    } catch (e) {
      console.log(e);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        <View style={styles.header}>
          <View style={[styles.avatar, { backgroundColor: colors.gain }]}>
            <Text style={styles.avatarText}>{(user?.name || 'U').slice(0, 1).toUpperCase()}</Text>
          </View>
          <View style={{ marginLeft: 14, flex: 1 }}>
            <Text style={[styles.name, { color: colors.text }]}>{user?.name}</Text>
            <Text style={[styles.email, { color: colors.textSecondary }]}>{user?.email}</Text>
          </View>
        </View>

        {/* Quick links */}
        <Text style={[styles.section, { color: colors.text }]}>Tools</Text>
        <View style={styles.row}>
          <TouchableOpacity
            testID="profile-templates-btn"
            onPress={() => router.push('/templates')}
            style={[styles.linkCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <View style={[styles.linkIcon, { backgroundColor: colors.infoSubtle }]}>
              <Ionicons name="layers-outline" size={20} color={colors.info} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.linkTitle, { color: colors.text }]}>Templates</Text>
              <Text style={[styles.linkSub, { color: colors.textTertiary }]}>7 pre-built strategies</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          </TouchableOpacity>
        </View>
        <View style={styles.row}>
          <TouchableOpacity
            testID="profile-alerts-btn"
            onPress={() => router.push('/alerts')}
            style={[styles.linkCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <View style={[styles.linkIcon, { backgroundColor: colors.warningSubtle }]}>
              <Ionicons name="notifications-outline" size={20} color={colors.warning} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.linkTitle, { color: colors.text }]}>Price Alerts</Text>
              <Text style={[styles.linkSub, { color: colors.textTertiary }]}>Manage your watchlist alerts</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          </TouchableOpacity>
        </View>

        {/* Preferences */}
        <Text style={[styles.section, { color: colors.text }]}>Preferences</Text>

        <View style={[styles.prefBlock, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.prefLabel, { color: colors.textTertiary }]}>DEFAULT EXPIRATION</Text>
          <View style={styles.chipRow}>
            {EXPIRATIONS.map((d) => {
              const active = prefs.default_expiration_days === d;
              return (
                <TouchableOpacity
                  key={d}
                  testID={`pref-expiration-${d}`}
                  onPress={() => update({ default_expiration_days: d })}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.gain : colors.bgSecondary,
                      borderColor: active ? colors.gain : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: active ? '#000' : colors.text, fontWeight: '700', fontSize: 12 }}>{d}d</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={[styles.prefBlock, { backgroundColor: colors.surface, borderColor: colors.border, marginTop: 12 }]}>
          <Text style={[styles.prefLabel, { color: colors.textTertiary }]}>RISK TOLERANCE</Text>
          <View style={styles.chipRow}>
            {RISKS.map((r) => {
              const active = prefs.risk_tolerance === r;
              return (
                <TouchableOpacity
                  key={r}
                  testID={`pref-risk-${r}`}
                  onPress={() => update({ risk_tolerance: r })}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.gain : colors.bgSecondary,
                      borderColor: active ? colors.gain : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: active ? '#000' : colors.text, fontWeight: '700', fontSize: 12 }}>
                    {r.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View
          style={[
            styles.prefBlock,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              marginTop: 12,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            },
          ]}
        >
          <View>
            <Text style={[styles.prefLabel, { color: colors.textTertiary, marginBottom: 4 }]}>APPEARANCE</Text>
            <Text style={{ color: colors.text, fontWeight: '700' }}>{mode === 'dark' ? 'Dark Mode' : 'Light Mode'}</Text>
          </View>
          <Switch
            testID="theme-toggle"
            value={mode === 'dark'}
            onValueChange={() => {
              toggle();
              update({ theme: mode === 'dark' ? 'light' : 'dark' });
            }}
            trackColor={{ false: '#aaa', true: colors.gain }}
            thumbColor={'#fff'}
          />
        </View>

        <TouchableOpacity
          testID="logout-button"
          onPress={logout}
          style={[styles.logout, { backgroundColor: colors.lossSubtle, borderColor: colors.loss }]}
        >
          <Ionicons name="log-out-outline" size={18} color={colors.loss} />
          <Text style={{ color: colors.loss, fontWeight: '800' }}>Sign Out</Text>
        </TouchableOpacity>

        <Text style={[styles.version, { color: colors.textTertiary }]}>Options Analyzer v1.0</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 8, marginTop: 8 },
  avatar: { width: 56, height: 56, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 22, fontWeight: '900', color: '#000' },
  name: { fontSize: 22, fontWeight: '800' },
  email: { fontSize: 13, marginTop: 2 },
  section: { fontSize: 14, fontWeight: '800', letterSpacing: 0.5, marginTop: 24, marginBottom: 12 },
  row: { marginBottom: 10 },
  linkCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
  },
  linkIcon: { width: 38, height: 38, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  linkTitle: { fontSize: 15, fontWeight: '700' },
  linkSub: { fontSize: 11, marginTop: 2 },
  prefBlock: { padding: 14, borderRadius: 14, borderWidth: 1 },
  prefLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1.2, marginBottom: 10 },
  chipRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  logout: {
    marginTop: 28,
    height: 50,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
  },
  version: { textAlign: 'center', marginTop: 18, fontSize: 11 },
});
