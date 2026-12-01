import { prisma } from "../lib/prisma.js";
import { sendToUser } from "../realtime/hub.js";
import { sendPushToUser } from "./push.service.js";
import type { Locale } from "../i18n/locale.js";

type NotificationKind =
  | "welcome"
  | "team_nap_suggestion"
  | "wake_request"
  | "rest_request"
  | "nap_ended"
  | "weekly_review"
  | "member_joined";

export type NotificationItem = {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  /** Relative time label derived from `createdAt` at read time, e.g. "2分前". */
  timestamp: string;
  read: boolean;
  group: "today" | "earlier";
};

export type NewNotification = {
  kind: NotificationKind;
  title: string;
  body: string;
};

/**
 * Per-user notification feed, persisted in Postgres (`Notification`
 * model) so it survives a restart. Every read/write is scoped to the one
 * user. `addNotification` is called from `nudge.service` (targets the
 * recipient) and `team.service` (notifies existing members on join /
 * removal / nap suggestion).
 *
 * The stored `createdAt` is authoritative; the relative `timestamp`
 * label and the `today` / `earlier` group are derived on every read so
 * they never go stale.
 */

const WELCOME: NewNotification = {
  kind: "welcome",
  title: "TEAM NAPにようこそ、仮眠をとりませんか?",
  body: "15分の仮眠から始めてみましょう。チームからの提案やお知らせもここに届きます。",
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function pad(n: number): string {
  return `${n}`.padStart(2, "0");
}

/** Server-local calendar day of `date` as "YYYY-MM-DD". Matches todayISO(). */
function localISODate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * The relative-time label + which section the item belongs to, both from
 * `createdAt`. Pure — exported for tests.
 *   ja → "たった今" / "2分前" / "3時間前" / "4日前" / "2026/11/1"
 *   en → "just now" / "2m ago" / "3h ago" / "4d ago" / "11/1/2026"
 */
export function describeTime(
  createdAt: Date,
  now: Date = new Date(),
  locale: Locale = "ja",
): { timestamp: string; group: "today" | "earlier" } {
  const diff = Math.max(0, now.getTime() - createdAt.getTime());
  const y = createdAt.getFullYear();
  const m = createdAt.getMonth() + 1;
  const d = createdAt.getDate();
  const en = locale === "en";

  let timestamp: string;
  if (diff < MINUTE) timestamp = en ? "just now" : "たった今";
  else if (diff < HOUR) {
    const n = Math.floor(diff / MINUTE);
    timestamp = en ? `${n}m ago` : `${n}分前`;
  } else if (diff < DAY) {
    const n = Math.floor(diff / HOUR);
    timestamp = en ? `${n}h ago` : `${n}時間前`;
  } else if (diff < 7 * DAY) {
    const n = Math.floor(diff / DAY);
    timestamp = en ? `${n}d ago` : `${n}日前`;
  } else timestamp = en ? `${m}/${d}/${y}` : `${y}/${m}/${d}`;

  const group =
    localISODate(createdAt) === localISODate(now) ? "today" : "earlier";
  return { timestamp, group };
}

type Row = {
  id: string;
  kind: string;
  title: string;
  body: string;
  readAt: Date | null;
  createdAt: Date;
};

function toItem(row: Row, now: Date, locale: Locale): NotificationItem {
  const { timestamp, group } = describeTime(row.createdAt, now, locale);
  return {
    id: row.id,
    kind: row.kind as NotificationKind,
    title: row.title,
    body: row.body,
    timestamp,
    read: row.readAt !== null,
    group,
  };
}

/**
 * Every feed starts with a single welcome notification. Seeded lazily on
 * the first read so it works for users created by any path (signup, seed,
 * legacy `ensureUser`). Idempotent — a second concurrent call is a no-op.
 */
async function ensureWelcome(userId: string): Promise<void> {
  const existing = await prisma.notification.findFirst({
    where: { userId, kind: "welcome" },
    select: { id: true },
  });
  if (existing) return;
  try {
    await prisma.notification.create({ data: { userId, ...WELCOME } });
  } catch {
    // Lost a race with a concurrent seed, or the user row is gone — the
    // feed just renders without the welcome item.
  }
}

export async function listNotifications(
  userId: string,
  locale: Locale = "ja",
): Promise<NotificationItem[]> {
  await ensureWelcome(userId);
  const rows = await prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });
  const now = new Date();
  return rows.map((r) => toItem(r, now, locale));
}

/** Append a notification to `userId`'s feed (and push it to their devices). */
export type AddNotificationOptions = {
  /**
   * Send an Expo push as well as writing the feed row. Default true.
   *
   * Pass `false` when the device already raises its own alert for this
   * event — the nap-end alarm is scheduled locally on the phone so it
   * fires with the app closed, and a server push on top of it would ring
   * twice for the same nap.
   */
  push?: boolean;
};

export async function addNotification(
  userId: string,
  input: NewNotification,
  options: AddNotificationOptions = {},
): Promise<NotificationItem> {
  const row = await prisma.notification.create({
    data: { userId, kind: input.kind, title: input.title, body: input.body },
  });
  // Pushed to the *recipient* over WS outside any request of theirs, so
  // there is no Accept-Language to go by. Needs a persisted `User.locale`
  // (not in this sample) — until then the live frame is Japanese, and the
  // next feed fetch re-renders the label in the client's language.
  const item = toItem(row, new Date(), "ja");

  // Deliver over the open socket first: it is instant, needs no push
  // permission, and is the only path that works on web at all.
  sendToUser(userId, { type: "notification", data: item });

  if (options.push !== false) {
    // Fire the push without blocking or risking the caller — the feed row
    // is already written. `sendPushToUser` handles opt-in + errors itself.
    void sendPushToUser(userId, {
      title: input.title,
      body: input.body,
      data: { kind: input.kind },
    });
  }

  return item;
}

export async function markNotificationRead(
  userId: string,
  id: string,
  locale: Locale = "ja",
): Promise<NotificationItem[]> {
  // Scoped to userId so another user's id is a silent no-op, matching the
  // previous in-memory behaviour.
  await prisma.notification.updateMany({
    where: { id, userId, readAt: null },
    data: { readAt: new Date() },
  });
  return listNotifications(userId, locale);
}

export async function markAllNotificationsRead(
  userId: string,
  locale: Locale = "ja",
): Promise<NotificationItem[]> {
  await ensureWelcome(userId);
  await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
  return listNotifications(userId, locale);
}
