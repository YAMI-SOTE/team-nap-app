import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import { Platform } from "react-native";

import { kvStore } from "@/services/kvStore";
import {
  getLocale,
  isLocale,
  setCurrentLocale,
  strings,
  type Dictionary,
  type Locale,
} from "./index";

const STORAGE_KEY = "teamnap.locale";

type I18nContextValue = {
  locale: Locale;
  /** The active dictionary: `t.login.title`, `t.home.resting({ count })`. */
  t: Dictionary;
  setLocale: (locale: Locale) => void;
};

const I18nContext = createContext<I18nContextValue | null>(null);

function syncDocumentLang(locale: Locale) {
  if (Platform.OS === "web" && typeof document !== "undefined") {
    document.documentElement.lang = locale;
  }
}

/**
 * Holds the app language. Starts from the device language, then applies
 * the user's saved choice. Kept on the device only in this sample — a
 * server-side `User.locale` is needed before push notifications and the
 * live WebSocket frames can follow the user's language.
 */
export function I18nProvider({ children }: PropsWithChildren) {
  const [locale, setLocaleState] = useState<Locale>(getLocale);

  useEffect(() => {
    let active = true;
    kvStore
      .getItemAsync(STORAGE_KEY)
      .then((saved) => {
        if (active && isLocale(saved)) {
          setCurrentLocale(saved);
          setLocaleState(saved);
        }
      })
      .catch(() => {
        // No saved preference / storage unavailable — keep the device default.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    syncDocumentLang(locale);
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    // Module state first, so requests fired by the re-render below
    // already carry the new Accept-Language.
    setCurrentLocale(next);
    setLocaleState(next);
    kvStore.setItemAsync(STORAGE_KEY, next).catch(() => {});
  }, []);

  const value = useMemo(
    () => ({ locale, t: strings(locale), setLocale }),
    [locale, setLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside <I18nProvider>");
  return value;
}
