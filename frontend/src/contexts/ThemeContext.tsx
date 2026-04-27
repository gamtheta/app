import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const THEME_KEY = '@options_analyzer_theme';

const darkColors = {
  bg: '#000000',
  bgSecondary: '#0A0B0D',
  surface: '#141519',
  surfaceElevated: '#1C1D22',
  border: '#22252D',
  text: '#FFFFFF',
  textSecondary: '#8A8D9B',
  textTertiary: '#5D6170',
  gain: '#00C805',
  gainSubtle: 'rgba(0, 200, 5, 0.15)',
  loss: '#FF5000',
  lossSubtle: 'rgba(255, 80, 0, 0.15)',
  warning: '#FFB300',
  warningSubtle: 'rgba(255, 179, 0, 0.15)',
  info: '#007AFF',
  infoSubtle: 'rgba(0, 122, 255, 0.15)',
};

const lightColors = {
  bg: '#FFFFFF',
  bgSecondary: '#F5F6F8',
  surface: '#FFFFFF',
  surfaceElevated: '#F0F1F4',
  border: '#E1E3E8',
  text: '#0A0B0D',
  textSecondary: '#5D6170',
  textTertiary: '#8A8D9B',
  gain: '#00A305',
  gainSubtle: 'rgba(0, 163, 5, 0.12)',
  loss: '#D43800',
  lossSubtle: 'rgba(212, 56, 0, 0.12)',
  warning: '#C68A00',
  warningSubtle: 'rgba(198, 138, 0, 0.12)',
  info: '#0066CC',
  infoSubtle: 'rgba(0, 102, 204, 0.12)',
};

type Mode = 'dark' | 'light';

interface ThemeState {
  mode: Mode;
  colors: typeof darkColors;
  toggle: () => void;
  setMode: (m: Mode) => void;
}

const ThemeContext = createContext<ThemeState | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<Mode>('dark');

  useEffect(() => {
    (async () => {
      const stored = (await AsyncStorage.getItem(THEME_KEY)) as Mode | null;
      if (stored === 'light' || stored === 'dark') setModeState(stored);
    })();
  }, []);

  const setMode = (m: Mode) => {
    setModeState(m);
    AsyncStorage.setItem(THEME_KEY, m).catch(() => {});
  };

  const toggle = () => setMode(mode === 'dark' ? 'light' : 'dark');

  const colors = mode === 'dark' ? darkColors : lightColors;
  return (
    <ThemeContext.Provider value={{ mode, colors, toggle, setMode }}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeState {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
