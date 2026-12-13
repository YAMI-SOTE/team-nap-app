import type { MailMessage } from "../services/mail.service.js";

/**
 * The "パスワード再設定" mail. Pure, so it can be unit-tested without
 * sending anything.
 *
 * Always carries the raw code (pasted into the app's reset screen). When
 * `appWebUrl` is known it also carries a one-tap link to the web app's
 * `/forgot-password?token=…`, which opens straight on the new-password
 * step.
 */
export function buildPasswordResetMail(input: {
  to: string;
  token: string;
  ttlMinutes: number;
  appWebUrl?: string;
}): MailMessage {
  const { to, token, ttlMinutes } = input;
  const link = input.appWebUrl
    ? `${input.appWebUrl.replace(/\/+$/, "")}/forgot-password?token=${encodeURIComponent(token)}`
    : null;

  const subject = "【Team Nap】パスワード再設定のご案内";

  const text = [
    "Team Nap をご利用いただきありがとうございます。",
    "パスワード再設定のリクエストを受け付けました。",
    "",
    ...(link
      ? ["以下のリンクから新しいパスワードを設定してください。", link, ""]
      : []),
    "アプリの「パスワードの再設定」画面で、次のリセットコードを入力することもできます。",
    token,
    "",
    `このリンク・コードの有効期限は${ttlMinutes}分です。一度使うと無効になります。`,
    "パスワードを再設定すると、すべての端末でログアウトされます。",
    "",
    "このメールに心当たりがない場合は、何もせずに破棄してください。パスワードは変更されません。",
  ].join("\n");

  const button = link
    ? `<p style="margin:24px 0;text-align:center">
        <a href="${escapeHtml(link)}" style="display:inline-block;background:#009CA0;color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:999px">新しいパスワードを設定する</a>
      </p>
      <p style="font-size:13px;color:#666">または、アプリの「パスワードの再設定」画面で次のリセットコードを入力してください。</p>`
    : `<p>アプリの「パスワードの再設定」画面で、次のリセットコードを入力してください。</p>`;

  const html = `<!doctype html>
<html lang="ja">
  <body style="margin:0;padding:24px;background:#f4f7f7;font-family:-apple-system,'Hiragino Sans','Noto Sans JP',sans-serif;color:#1f2933">
    <div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px;padding:32px">
      <h1 style="margin:0 0 16px;font-size:20px;color:#009CA0">パスワードの再設定</h1>
      <p>Team Nap をご利用いただきありがとうございます。<br>パスワード再設定のリクエストを受け付けました。</p>
      ${button}
      <p style="font-family:Menlo,Consolas,monospace;font-size:14px;background:#f4f7f7;border-radius:8px;padding:12px;word-break:break-all">${escapeHtml(token)}</p>
      <p style="font-size:13px;color:#666">有効期限は${ttlMinutes}分です。一度使うと無効になります。<br>パスワードを再設定すると、すべての端末でログアウトされます。</p>
      <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0">
      <p style="font-size:12px;color:#999">このメールに心当たりがない場合は、何もせずに破棄してください。パスワードは変更されません。</p>
    </div>
  </body>
</html>`;

  return { to, subject, html, text };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
