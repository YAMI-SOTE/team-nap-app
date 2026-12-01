import type ja from "./locales/ja";

export const LOCALES = ["ja", "en"] as const;
export type Locale = (typeof LOCALES)[number];

/**
 * `typeof ja` with string literals widened to `string`, so other locales
 * must have exactly the same keys and the same function signatures, but
 * may say different things.
 */
type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => string
    ? (...args: A) => string
    : T extends [string, string]
      ? [string, string]
      : { [K in keyof T]: Widen<T[K]> };

export type Dictionary = Widen<typeof ja>;
