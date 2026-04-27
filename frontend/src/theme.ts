// Centralized theme tokens (Robinhood-like OLED dark)
export const theme = {
  colors: {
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
  },
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
  radius: { sm: 8, md: 12, lg: 16, xl: 24, full: 9999 },
};

export type ThemeColors = typeof theme.colors;
