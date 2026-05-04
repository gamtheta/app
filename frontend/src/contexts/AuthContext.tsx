import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { api, TOKEN_KEY, REFRESH_TOKEN_KEY, formatApiError, setAuthFailureHandler } from '../lib/api';
import { registerForPushNotifications } from '../lib/notifications';
import { registerBackgroundAlertCheck } from '../lib/backgroundTasks';
import { User } from '../types';

interface AuthState {
  user: User | null | undefined; // undefined = loading
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  updatePreferences: (prefs: Partial<NonNullable<User['preferences']>>) => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setAuthFailureHandler(() => setUser(null));
    (async () => {
      try {
        const token = await AsyncStorage.getItem(TOKEN_KEY);
        if (!token) {
          setUser(null);
          return;
        }
        const { data } = await api.get('/auth/me');
        setUser(data);
      } catch {
        await AsyncStorage.multiRemove([TOKEN_KEY, REFRESH_TOKEN_KEY]);
        setUser(null);
      }
    })();
    return () => setAuthFailureHandler(null);
  }, []);

  // Post-auth side effects: register background fetch task + expo push token.
  // These are resilient no-ops on web / Expo Go / without EAS projectId.
  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const bgStatus = await registerBackgroundAlertCheck();
        console.log('[bg-task] status:', bgStatus);
      } catch (e) {
        console.log('[bg-task] registration error', e);
      }
      try {
        const pushStatus = await registerForPushNotifications();
        console.log('[push] status:', pushStatus);
      } catch (e) {
        console.log('[push] registration error', e);
      }
    })();
  }, [user]);

  const persistTokens = async (access: string, refresh?: string) => {
    await AsyncStorage.setItem(TOKEN_KEY, access);
    if (refresh) await AsyncStorage.setItem(REFRESH_TOKEN_KEY, refresh);
  };

  const login = async (email: string, password: string) => {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', { email, password });
      await persistTokens(data.access_token, data.refresh_token);
      setUser(data.user);
    } catch (e: any) {
      throw new Error(formatApiError(e?.response?.data?.detail) || e?.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const register = async (email: string, password: string, name: string) => {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/register', { email, password, name });
      await persistTokens(data.access_token, data.refresh_token);
      setUser(data.user);
    } catch (e: any) {
      throw new Error(formatApiError(e?.response?.data?.detail) || e?.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    await AsyncStorage.multiRemove([TOKEN_KEY, REFRESH_TOKEN_KEY]);
    setUser(null);
  };

  // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
  const loginWithGoogle = async () => {
    setLoading(true);
    try {
      // Use the public preview URL as the OAuth return URL.
      // expo-web-browser closes when the user lands on a URL that starts with returnUrl.
      const backendUrl = process.env.EXPO_PUBLIC_BACKEND_URL;
      if (!backendUrl) throw new Error('Backend URL not configured');
      const returnUrl = backendUrl; // landing page on our preview domain
      const authUrl = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(returnUrl)}`;

      let resultUrl: string | null = null;

      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        // On web preview, do a top-level redirect; the AuthCallback route will
        // handle the returned hash. We resolve the promise once redirect happens.
        window.location.href = authUrl;
        return;
      } else {
        const result = await WebBrowser.openAuthSessionAsync(authUrl, returnUrl, {
          showInRecents: true,
        });
        if (result.type !== 'success' || !result.url) {
          throw new Error('Sign-in cancelled');
        }
        resultUrl = result.url;
      }

      // Parse session_id from URL fragment
      const m = resultUrl.match(/[#&?]session_id=([^&]+)/);
      const sessionId = m ? decodeURIComponent(m[1]) : null;
      if (!sessionId) throw new Error('No session id returned from Google');

      const { data } = await api.post('/auth/google-session', { session_id: sessionId });
      await AsyncStorage.setItem(TOKEN_KEY, data.access_token);
      setUser(data.user);
    } catch (e: any) {
      throw new Error(formatApiError(e?.response?.data?.detail) || e?.message || 'Google sign-in failed');
    } finally {
      setLoading(false);
    }
  };

  const updatePreferences = async (prefs: Partial<NonNullable<User['preferences']>>) => {
    if (!user) return;
    const merged = { ...user.preferences, ...prefs };
    const { data } = await api.put('/auth/preferences', {
      default_expiration_days: merged.default_expiration_days ?? 30,
      risk_tolerance: merged.risk_tolerance ?? 'moderate',
      theme: merged.theme ?? 'dark',
    });
    setUser(data);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, loginWithGoogle, logout, updatePreferences }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
