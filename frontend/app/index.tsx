import React, { useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../src/contexts/AuthContext';
import { useTheme } from '../src/contexts/ThemeContext';

export default function Index() {
  const { user } = useAuth();
  const { colors } = useTheme();
  const router = useRouter();

  useEffect(() => {
    if (user === undefined) return; // still loading
    if (user) router.replace('/(tabs)/dashboard');
    else router.replace('/login');
  }, [user, router]);

  return (
    <View testID="auth-gate" style={[styles.container, { backgroundColor: colors.bg }]}>
      <Text style={[styles.brand, { color: colors.gain }]}>OPTIONS</Text>
      <Text style={[styles.brandSub, { color: colors.text }]}>ANALYZER</Text>
      <ActivityIndicator color={colors.gain} style={{ marginTop: 24 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  brand: { fontSize: 36, fontWeight: '900', letterSpacing: 6 },
  brandSub: { fontSize: 18, fontWeight: '300', letterSpacing: 8, marginTop: 4 },
});
