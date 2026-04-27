import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, TOKEN_KEY, formatApiError } from '../lib/api';
import { User } from '../types';

interface AuthState {
  user: User | null | undefined; // undefined = loading
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  logout: () => Promise<void>;
  updatePreferences: (prefs: Partial<NonNullable<User['preferences']>>) => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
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
        await AsyncStorage.removeItem(TOKEN_KEY);
        setUser(null);
      }
    })();
  }, []);

  const login = async (email: string, password: string) => {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', { email, password });
      await AsyncStorage.setItem(TOKEN_KEY, data.access_token);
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
      await AsyncStorage.setItem(TOKEN_KEY, data.access_token);
      setUser(data.user);
    } catch (e: any) {
      throw new Error(formatApiError(e?.response?.data?.detail) || e?.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    await AsyncStorage.removeItem(TOKEN_KEY);
    setUser(null);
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
    <AuthContext.Provider value={{ user, loading, login, register, logout, updatePreferences }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
