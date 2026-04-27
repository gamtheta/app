import React, { useEffect, useState } from 'react';
import { View, ActivityIndicator, StyleSheet, Text, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useAuth } from '../src/contexts/AuthContext';
import { useTheme } from '../src/contexts/ThemeContext';
import { api, TOKEN_KEY } from '../src/lib/api';

export default function Index() {
  const { user } = useAuth();
  const { colors } = useTheme();
  const router = useRouter();
  const [exchanging, setExchanging] = useState(false);

  // Web-only: handle Google OAuth callback that lands here with #session_id=...
  // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const m = window.location.hash.match(/[#&]session_id=([^&]+)/);
    if (!m) return;
    const sessionId = decodeURIComponent(m[1]);
    setExchanging(true);
    (async () => {
      try {
        const { data } = await api.post('/auth/google-session', { session_id: sessionId });
        await AsyncStorage.setItem(TOKEN_KEY, data.access_token);
        // Clear the hash so a refresh doesn't try to re-exchange a used session id
        window.location.hash = '';
        // Force a reload so AuthContext re-reads the token from storage
        window.location.replace('/');
      } catch (e) {
        console.log('Google session exchange failed', e);
        window.location.hash = '';
        setExchanging(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (exchanging) return;
    if (user === undefined) return; // still loading
    if (user) router.replace('/(tabs)/dashboard');
    else router.replace('/login');
  }, [user, router, exchanging]);

  return (
    <View testID="auth-gate" style={[styles.container, { backgroundColor: colors.bg }]}>
      <Text style={[styles.brand, { color: colors.gain }]}>OPTIONS</Text>
      <Text style={[styles.brandSub, { color: colors.text }]}>ANALYZER</Text>
      <ActivityIndicator color={colors.gain} style={{ marginTop: 24 }} />
      {exchanging && (
        <Text style={[styles.brandHint, { color: colors.textSecondary }]}>
          Completing Google sign-in…
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  brand: { fontSize: 36, fontWeight: '900', letterSpacing: 6 },
  brandSub: { fontSize: 18, fontWeight: '300', letterSpacing: 8, marginTop: 4 },
  brandHint: { fontSize: 12, marginTop: 18, letterSpacing: 1 },
});
