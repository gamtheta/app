import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '../src/contexts/AuthContext';
import { useTheme } from '../src/contexts/ThemeContext';

export default function LoginScreen() {
  const { login, loginWithGoogle, loading } = useAuth();
  const { colors } = useTheme();
  const router = useRouter();
  const [email, setEmail] = useState('admin@options.app');
  const [password, setPassword] = useState('Admin123!');
  const [error, setError] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleLogin = async () => {
    setError(null);
    try {
      await login(email, password);
      router.replace('/(tabs)/dashboard');
    } catch (e: any) {
      setError(e?.message || 'Login failed');
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      await loginWithGoogle();
      router.replace('/(tabs)/dashboard');
    } catch (e: any) {
      setError(e?.message || 'Google sign-in failed');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.brandWrap}>
            <Text style={[styles.brand, { color: colors.gain }]}>OPTIONS</Text>
            <Text style={[styles.brandSub, { color: colors.text }]}>ANALYZER</Text>
            <Text style={[styles.tagline, { color: colors.textSecondary }]}>
              Pro-grade options strategy lab in your pocket
            </Text>
          </View>

          <View style={styles.form}>
            <Text style={[styles.label, { color: colors.textTertiary }]}>EMAIL</Text>
            <TextInput
              testID="login-email-input"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="you@example.com"
              placeholderTextColor={colors.textTertiary}
              style={[
                styles.input,
                { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border },
              ]}
            />
            <Text style={[styles.label, { color: colors.textTertiary, marginTop: 16 }]}>PASSWORD</Text>
            <TextInput
              testID="login-password-input"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="••••••••"
              placeholderTextColor={colors.textTertiary}
              style={[
                styles.input,
                { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border },
              ]}
            />

            {error && (
              <Text testID="login-error" style={[styles.error, { color: colors.loss }]}>
                {error}
              </Text>
            )}

            <TouchableOpacity
              testID="login-submit-button"
              onPress={handleLogin}
              disabled={loading}
              activeOpacity={0.7}
              style={[styles.primary, { backgroundColor: colors.gain }]}
            >
              {loading ? (
                <ActivityIndicator color="#000" />
              ) : (
                <Text style={styles.primaryText}>Sign In</Text>
              )}
            </TouchableOpacity>

            <View style={styles.dividerWrap}>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <Text style={[styles.dividerText, { color: colors.textTertiary }]}>OR</Text>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
            </View>

            <TouchableOpacity
              testID="login-google-button"
              onPress={handleGoogle}
              disabled={googleLoading}
              activeOpacity={0.7}
              style={[styles.googleBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              {googleLoading ? (
                <ActivityIndicator color={colors.text} />
              ) : (
                <>
                  <Ionicons name="logo-google" size={18} color={colors.text} />
                  <Text style={[styles.googleText, { color: colors.text }]}>Continue with Google</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              testID="go-to-register-button"
              onPress={() => router.push('/register')}
              style={styles.secondary}
            >
              <Text style={[styles.secondaryText, { color: colors.text }]}>
                New here? <Text style={{ color: colors.gain, fontWeight: '700' }}>Create account</Text>
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { flexGrow: 1, padding: 24, justifyContent: 'center' },
  brandWrap: { alignItems: 'center', marginBottom: 48 },
  brand: { fontSize: 38, fontWeight: '900', letterSpacing: 6 },
  brandSub: { fontSize: 18, fontWeight: '300', letterSpacing: 8, marginTop: 4 },
  tagline: { fontSize: 13, marginTop: 16, textAlign: 'center', maxWidth: 260 },
  form: {},
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 1.4, marginBottom: 8 },
  input: {
    height: 54,
    borderRadius: 14,
    paddingHorizontal: 16,
    fontSize: 16,
    borderWidth: 1,
  },
  error: { fontSize: 13, marginTop: 12, fontWeight: '600' },
  primary: {
    height: 56,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 28,
  },
  primaryText: { color: '#000', fontSize: 16, fontWeight: '800' },
  dividerWrap: { flexDirection: 'row', alignItems: 'center', marginTop: 20, gap: 10 },
  divider: { flex: 1, height: 1 },
  dividerText: { fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  googleBtn: {
    height: 56,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
  },
  googleText: { fontSize: 15, fontWeight: '700' },
  secondary: { marginTop: 20, alignItems: 'center' },
  secondaryText: { fontSize: 14 },
});
