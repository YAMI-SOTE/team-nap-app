import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

/**
 * Small persistent key/value store: `expo-secure-store` on native
 * (Keychain / Keystore), `localStorage` on web where SecureStore is a
 * no-op. Shared by the session token and app preferences (language).
 */
const webStore = {
  getItemAsync: async (key: string): Promise<string | null> => {
    try {
      return typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  },
  setItemAsync: async (key: string, value: string): Promise<void> => {
    if (typeof localStorage !== "undefined") localStorage.setItem(key, value);
  },
  deleteItemAsync: async (key: string): Promise<void> => {
    if (typeof localStorage !== "undefined") localStorage.removeItem(key);
  },
};

export const kvStore = Platform.OS === "web" ? webStore : SecureStore;
