import { toClockTime, toISODate } from "@/utils/date";

/**
 * 仮眠タイマーの計算。画面ロック中は JS が止まるので、残り時間は 1 秒ずつ
 * 数えず、必ず「終了予定時刻 − 現在時刻」で出す。
 *
 * 時刻はすべてエポックミリ秒。「まだ始めていない」状態は `null` で表す。
 */
export type NapTimer =
  | { status: "running"; startedAt: number; durationMs: number; endsAt: number }
  | {
      status: "paused";
      startedAt: number;
      durationMs: number;
      pausedAt: number;
      remainingMs: number;
    };

export type RunningNapTimer = Extract<NapTimer, { status: "running" }>;

export function startNapTimer(durationMs: number, now: number): RunningNapTimer {
  return {
    status: "running",
    startedAt: now,
    durationMs,
    endsAt: now + durationMs,
  };
}

/** 残りミリ秒。予定時刻を過ぎたら 0 のまま。 */
export function remainingMs(timer: NapTimer, now: number): number {
  const left = timer.status === "running" ? timer.endsAt - now : timer.remainingMs;
  return Math.min(Math.max(left, 0), timer.durationMs);
}

/** 表示用の残り秒数（切り上げ。0 になるのは本当に終わったときだけ）。 */
export function remainingSeconds(timer: NapTimer, now: number): number {
  return Math.ceil(remainingMs(timer, now) / 1000);
}

export function pauseNapTimer(timer: NapTimer, now: number): NapTimer {
  if (timer.status === "paused") return timer;
  return {
    status: "paused",
    startedAt: timer.startedAt,
    durationMs: timer.durationMs,
    pausedAt: now,
    remainingMs: remainingMs(timer, now),
  };
}

/** 再開。止めていた時間のぶん、終了予定時刻が後ろにずれる。 */
export function resumeNapTimer(timer: NapTimer, now: number): RunningNapTimer {
  if (timer.status === "running") return timer;
  return {
    status: "running",
    startedAt: timer.startedAt,
    durationMs: timer.durationMs,
    endsAt: now + timer.remainingMs,
  };
}

/**
 * 記録に使う仮眠の範囲。`minutes` に一時停止した時間は入らない。
 * 終わりは、予定時刻を過ぎていれば予定時刻、一時停止中なら止めた時刻。
 */
export function napWindow(timer: NapTimer, now: number) {
  const end = new Date(
    timer.status === "running" ? Math.min(now, timer.endsAt) : timer.pausedAt,
  );
  return {
    minutes: Math.round((timer.durationMs - remainingMs(timer, now)) / 60_000),
    date: toISODate(end),
    start: toClockTime(new Date(timer.startedAt)),
    end: toClockTime(end),
  };
}

/** 端末に保存した値を読み戻す。形が違えば `null`（仮眠なしとして扱う）。 */
export function parseNapTimer(value: unknown): NapTimer | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const { status, startedAt, durationMs, endsAt, pausedAt, remainingMs: left } = v;
  if (!isTime(startedAt) || !isTime(durationMs)) return null;
  if (status === "running" && isTime(endsAt)) {
    return { status, startedAt, durationMs, endsAt };
  }
  if (status === "paused" && isTime(pausedAt) && isTime(left)) {
    return { status, startedAt, durationMs, pausedAt, remainingMs: left };
  }
  return null;
}

function isTime(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}
