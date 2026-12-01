import type { Locale } from "../i18n/locale.js";

/**
 * Request augmentation. `authenticate` (src/middleware/authenticate.middleware.ts)
 * sets `req.auth` after resolving a session token; `currentUserId(req)`
 * reads it. `resolveLocale` (src/i18n/locale.ts) sets `req.locale`.
 */
declare global {
  namespace Express {
    interface Request {
      auth?: {
        userId: string;
        sessionId: string;
      };
      /** Response language from Accept-Language. Always set by `resolveLocale`. */
      locale?: Locale;
    }
  }
}

export {};
