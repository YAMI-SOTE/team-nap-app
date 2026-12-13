import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { HttpError } from "../lib/http-error.js";
import { log } from "../lib/logger.js";
import { hashPassword } from "../lib/password.js";
import { buildPasswordResetMail } from "../lib/password-reset-mail.js";
import { generateToken, hashToken } from "../lib/tokens.js";
import { isMailConfigured, sendMail } from "./mail.service.js";
import { revokeAllSessions } from "./session.service.js";

/**
 * "Forgot password" flow — reached from the login screen and from
 * Settings → アカウント → パスワードを変更.
 *
 * `requestReset` never reveals whether an email exists — it always
 * resolves. The token is mailed via Resend (`mail.service.ts`); outside
 * production it is also returned in the response for testing. Requests
 * for the same account inside `PASSWORD_RESET_COOLDOWN_SECONDS` are
 * swallowed so the endpoint can't be used to flood an inbox.
 *
 * `confirmReset` is single-use, time-limited, and on success writes the
 * new hash to `User.passwordHash`, marks the token used and revokes every
 * existing session.
 */

function ttlFromNow(): Date {
  return new Date(Date.now() + env.PASSWORD_RESET_TTL_MINUTES * 60 * 1000);
}

export async function requestReset(
  rawEmail: string,
): Promise<{ resetToken?: string }> {
  const email = rawEmail.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return {};

  if (env.PASSWORD_RESET_COOLDOWN_SECONDS > 0) {
    const recent = await prisma.passwordResetToken.findFirst({
      where: {
        userId: user.id,
        usedAt: null,
        createdAt: {
          gt: new Date(Date.now() - env.PASSWORD_RESET_COOLDOWN_SECONDS * 1000),
        },
      },
      select: { id: true },
    });
    if (recent) {
      log(
        "info",
        "password_reset_cooldown",
        { userId: user.id },
        `[password-reset] cooldown — not re-sending to user ${user.id}`,
      );
      return {};
    }
  }

  // Invalidate any tokens still outstanding for this user, then issue one.
  await prisma.passwordResetToken.updateMany({
    where: { userId: user.id, usedAt: null },
    data: { usedAt: new Date() },
  });

  const token = generateToken();
  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt: ttlFromNow(),
    },
  });

  if (isMailConfigured()) {
    // Not awaited: the response must not wait on (or reveal) delivery.
    // sendMail never throws and logs its own failures.
    void sendMail(
      buildPasswordResetMail({
        to: user.email,
        token,
        ttlMinutes: env.PASSWORD_RESET_TTL_MINUTES,
        appWebUrl: env.APP_WEB_URL,
      }),
    );
  }

  // The raw token is a credential. Log it only where there is no other
  // way to get it (no mail configured) or outside production.
  if (!isMailConfigured() || env.NODE_ENV !== "production") {
    console.log(
      `[password-reset] token for ${email}: ${token} ` +
        `(expires in ${env.PASSWORD_RESET_TTL_MINUTES}m)`,
    );
  }

  // Never leak the token in production responses.
  return env.NODE_ENV === "production" ? {} : { resetToken: token };
}

export async function confirmReset(
  token: string,
  newPassword: string,
): Promise<void> {
  const row = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
  });
  if (!row || row.usedAt || row.expiresAt.getTime() <= Date.now()) {
    throw HttpError.badRequest("リセット用リンクが無効または期限切れです");
  }

  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction([
    prisma.passwordResetToken.update({
      where: { id: row.id },
      data: { usedAt: new Date() },
    }),
    prisma.user.update({
      where: { id: row.userId },
      data: { passwordHash },
    }),
  ]);

  // A password change ends every existing session.
  await revokeAllSessions(row.userId);
}
