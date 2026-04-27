const store: Record<string, string> = {};
export default {
  getItem: async (k: string) => (k in store ? store[k] : null),
  setItem: async (k: string, v: string) => { store[k] = v; },
  removeItem: async (k: string) => { delete store[k]; },
  multiRemove: async (keys: string[]) => { keys.forEach((k) => delete store[k]); },
  clear: async () => { Object.keys(store).forEach((k) => delete store[k]); },
};
