import { deviceStore } from "@/services/deviceStore";

/** Persistent store for the session bearer token. */
const TOKEN_KEY = "teamnap.session.token";

export const authStorage = {
  getToken: (): Promise<string | null> => deviceStore.getItemAsync(TOKEN_KEY),
  setToken: (token: string): Promise<void> =>
    deviceStore.setItemAsync(TOKEN_KEY, token),
  clearToken: (): Promise<void> => deviceStore.deleteItemAsync(TOKEN_KEY),
};
