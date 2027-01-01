import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

/**
 * Small on-device key-value store. `expo-secure-store` on native
 * (Keychain / Keystore); `localStorage` on web where SecureStore is a no-op.
 */
const webStore = {
  getItemAsync: async (key: string): Promise<string | null> =>
    typeof localStorage !== "undefined" ? localStorage.getItem(key) : null,
  setItemAsync: async (key: string, value: string): Promise<void> => {
    if (typeof localStorage !== "undefined") localStorage.setItem(key, value);
  },
  deleteItemAsync: async (key: string): Promise<void> => {
    if (typeof localStorage !== "undefined") localStorage.removeItem(key);
  },
};

export const deviceStore = Platform.OS === "web" ? webStore : SecureStore;
