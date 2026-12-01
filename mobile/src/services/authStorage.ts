import { kvStore } from "./kvStore";

/**
 * Persistent store for the session bearer token (see `kvStore` for where
 * it lives on each platform).
 */

const TOKEN_KEY = "teamnap.session.token";

export const authStorage = {
  getToken: (): Promise<string | null> => kvStore.getItemAsync(TOKEN_KEY),
  setToken: (token: string): Promise<void> =>
    kvStore.setItemAsync(TOKEN_KEY, token),
  clearToken: (): Promise<void> => kvStore.deleteItemAsync(TOKEN_KEY),
};
