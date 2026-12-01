import type { RequestHandler } from "express";

/**
 * Languages the API can answer in. Japanese is the default, so a client
 * that sends no `Accept-Language` (every build before i18n) is unaffected.
 */
export const LOCALES = ["ja", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "ja";

function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value);
}

/**
 * Pick the best supported locale from an `Accept-Language` header.
 * "en-US,en;q=0.9,ja;q=0.8" → "en". Unknown / missing → DEFAULT_LOCALE.
 */
export function parseAcceptLanguage(header: string | undefined): Locale {
  if (!header) return DEFAULT_LOCALE;

  const ranked = header
    .split(",")
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params
        .map((p) => p.trim())
        .find((p) => p.startsWith("q="));
      const quality = q ? Number(q.slice(2)) : 1;
      return {
        base: tag.trim().toLowerCase().split("-")[0],
        quality: Number.isFinite(quality) ? quality : 0,
        index,
      };
    })
    .filter((entry) => entry.base && entry.quality > 0)
    // Highest q first; ties keep header order.
    .sort((a, b) => b.quality - a.quality || a.index - b.index);

  return ranked.find((entry) => isLocale(entry.base))?.base as Locale | undefined
    ?? DEFAULT_LOCALE;
}

/** Sets `req.locale` for every request. Mounted before the routers. */
export const resolveLocale: RequestHandler = (req, _res, next) => {
  req.locale = parseAcceptLanguage(req.headers["accept-language"]);
  next();
};
