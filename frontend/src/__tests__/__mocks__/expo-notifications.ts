// Stub for expo-notifications used in pure-logic Jest tests
export function setNotificationHandler() {}
export async function getPermissionsAsync() { return { status: 'granted' }; }
export async function requestPermissionsAsync() { return { status: 'granted' }; }
export async function scheduleNotificationAsync() { return 'mock-notification-id'; }
