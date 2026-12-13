/**
 * Transactional mail via Resend (https://resend.com/docs/api-reference/emails/send-email).
 *
 * Plain `fetch` against the REST API — one endpoint, so no SDK.
 *
 * Best-effort by design, like `push.service.ts`: `sendMail` never throws.
 * It resolves `true` when Resend accepted the message, `false` otherwise
 * (not configured, rejected, network error), and logs why.
 *
 * Testing note: with the default `MAIL_FROM` (`onboarding@resend.dev`)
 * Resend only delivers to the address that owns the Resend account; any
 * other recipient is rejected with a 403. That is expected until a domain
 * is verified and `MAIL_FROM` is switched to it.
 */

import { env } from "../config/env.js";
import { log } from "../lib/logger.js";

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const TIMEOUT_MS = 10_000;

export type MailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export function isMailConfigured(): boolean {
  return env.RESEND_API_KEY !== undefined;
}

export async function sendMail(message: MailMessage): Promise<boolean> {
  if (!env.RESEND_API_KEY) return false;

  try {
    const res = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.MAIL_FROM,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      log(
        "error",
        "mail_rejected",
        { subject: message.subject, status: res.status, detail },
        `[mail] Resend rejected "${message.subject}" (${res.status}): ${detail}`,
      );
      return false;
    }
    const { id } = (await res.json().catch(() => ({}))) as { id?: string };
    log(
      "info",
      "mail_sent",
      { subject: message.subject, resendId: id ?? null },
      `[mail] sent "${message.subject}" (resend id ${id ?? "?"})`,
    );
    return true;
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    log(
      "error",
      "mail_failed",
      { subject: message.subject, error },
      `[mail] failed to send "${message.subject}": ${error}`,
    );
    return false;
  }
}
