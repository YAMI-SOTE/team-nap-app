import type { Locale } from "./locale.js";

/**
 * User-facing API error messages, keyed by a stable `code`.
 *
 * The client receives `{ error, code }`: `error` is already in the
 * request's language, and `code` lets a client show its own wording or
 * branch on the failure without string-matching a sentence.
 *
 * Migration path: errors thrown with a free-text message (no code) keep
 * working exactly as before — they are still sent in Japanese. Move them
 * here one service at a time.
 */
export const ERROR_MESSAGES = {
  // Generic defaults used by the HttpError helpers.
  bad_request: { ja: "不正なリクエストです", en: "Invalid request." },
  unauthorized: { ja: "認証が必要です", en: "Please sign in." },
  forbidden: { ja: "権限がありません", en: "You don't have permission to do that." },
  not_found: { ja: "見つかりません", en: "Not found." },
  conflict: { ja: "競合が発生しました", en: "That conflicts with the current state." },
  bad_gateway: {
    ja: "外部サービスとの通信に失敗しました",
    en: "Couldn't reach an external service.",
  },
  internal: { ja: "サーバーエラーが発生しました", en: "Something went wrong on our side." },

  // Session (src/middleware/authenticate.middleware.ts).
  login_required: { ja: "ログインが必要です", en: "Please sign in." },
  session_revoked: {
    ja: "このセッションは無効になっています。もう一度ログインしてください",
    en: "This session has ended. Please sign in again.",
  },
  session_expired: {
    ja: "セッションが無効または期限切れです",
    en: "Your session is invalid or has expired.",
  },

  // Auth (src/services/auth.service.ts).
  email_taken: {
    ja: "このメールアドレスは既に登録されています",
    en: "This email address is already registered.",
  },
  account_not_found: { ja: "アカウントが存在しません", en: "That account doesn't exist." },
  invalid_credentials: {
    ja: "メールアドレスまたはパスワードが正しくありません",
    en: "Incorrect email address or password.",
  },
  wrong_current_password: {
    ja: "現在のパスワードが正しくありません",
    en: "Your current password is incorrect.",
  },
} as const satisfies Record<string, Record<Locale, string>>;

export type ErrorCode = keyof typeof ERROR_MESSAGES;

export function errorMessage(code: ErrorCode, locale: Locale): string {
  return ERROR_MESSAGES[code][locale];
}
