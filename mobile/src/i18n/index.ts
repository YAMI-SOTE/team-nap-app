import en from "./locales/en";
import ja from "./locales/ja";
import { LOCALES, type Dictionary, type Locale } from "./types";

export { LOCALES };
export type { Dictionary, Locale };

const DICTIONARIES: Record<Locale, Dictionary> = { ja, en };

/** Japanese unless the device prefers English. */
export function detectDeviceLocale(): Locale {
  try {
    const tag = Intl.DateTimeFormat().resolvedOptions().locale ?? "";
    return tag.toLowerCase().startsWith("en") ? "en" : "ja";
  } catch {
    return "ja";
  }
}

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/**
 * The active locale, readable outside React (the API client needs it for
 * `Accept-Language` and its own error text). `I18nProvider` is the only
 * writer.
 */
let currentLocale: Locale = detectDeviceLocale();

export function getLocale(): Locale {
  return currentLocale;
}

export function setCurrentLocale(locale: Locale): void {
  currentLocale = locale;
}

/** Strings for `locale` (default: the active one). Non-React callers use this. */
export function strings(locale: Locale = currentLocale): Dictionary {
  return DICTIONARIES[locale];
}
