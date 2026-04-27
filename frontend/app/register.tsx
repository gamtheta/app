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
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '../src/contexts/AuthContext';
import { useTheme } from '../src/contexts/ThemeContext';

export default function RegisterScreen() {
  const { register, loading } = useAuth();
  const { colors } = useTheme();
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleRegister = async () => {
    setError(null);
    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }
    try {
      await register(email, password, name);
      router.replace('/(tabs)/dashboard');
    } catch (e: any) {
      setError(e?.message || 'Registration failed');
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Text style={[styles.title, { color: colors.text }]}>Create account</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Build, analyze and manage option strategies
          </Text>

          <Text style={[styles.label, { color: colors.textTertiary }]}>NAME</Text>
          <TextInput
            testID="register-name-input"
            value={name}
            onChangeText={setName}
            placeholder="Jane Doe"
            placeholderTextColor={colors.textTertiary}
            style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]}
          />
          <Text style={[styles.label, { color: colors.textTertiary, marginTop: 16 }]}>EMAIL</Text>
          <TextInput
            testID="register-email-input"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="you@example.com"
            placeholderTextColor={colors.textTertiary}
            style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]}
          />
          <Text style={[styles.label, { color: colors.textTertiary, marginTop: 16 }]}>PASSWORD</Text>
          <TextInput
            testID="register-password-input"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="At least 6 characters"
            placeholderTextColor={colors.textTertiary}
            style={[styles.input, { backgroundColor: colors.surface, color: colors.text, borderColor: colors.border }]}
          />

          {error && (
            <Text testID="register-error" style={[styles.error, { color: colors.loss }]}>
              {error}
            </Text>
          )}

          <TouchableOpacity
            testID="register-submit-button"
            onPress={handleRegister}
            disabled={loading}
            activeOpacity={0.7}
            style={[styles.primary, { backgroundColor: colors.gain }]}
          >
            {loading ? <ActivityIndicator color="#000" /> : <Text style={styles.primaryText}>Create Account</Text>}
          </TouchableOpacity>

          <TouchableOpacity onPress={() => router.back()} style={styles.secondary} testID="back-to-login-button">
            <Text style={[styles.secondaryText, { color: colors.text }]}>
              Already have an account? <Text style={{ color: colors.gain, fontWeight: '700' }}>Sign in</Text>
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { flexGrow: 1, padding: 24, justifyContent: 'center' },
  title: { fontSize: 30, fontWeight: '800', marginBottom: 6 },
  subtitle: { fontSize: 14, marginBottom: 32 },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 1.4, marginBottom: 8 },
  input: { height: 54, borderRadius: 14, paddingHorizontal: 16, fontSize: 16, borderWidth: 1 },
  error: { fontSize: 13, marginTop: 12, fontWeight: '600' },
  primary: {
    height: 56,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 28,
  },
  primaryText: { color: '#000', fontSize: 16, fontWeight: '800' },
  secondary: { marginTop: 20, alignItems: 'center' },
  secondaryText: { fontSize: 14 },
});
