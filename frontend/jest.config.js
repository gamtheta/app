/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/src/__tests__/**/*.test.ts'],
  transform: {
    '^.+\\.tsx?$': ['ts-jest', { tsconfig: { jsx: 'react', esModuleInterop: true, allowJs: true } }],
  },
  moduleFileExtensions: ['ts', 'tsx', 'js', 'json'],
  // Mock heavy/native deps that the pure-logic libs touch transitively
  moduleNameMapper: {
    '^expo-notifications$': '<rootDir>/src/__tests__/__mocks__/expo-notifications.ts',
    '^@react-native-async-storage/async-storage$': '<rootDir>/src/__tests__/__mocks__/async-storage.ts',
  },
};
