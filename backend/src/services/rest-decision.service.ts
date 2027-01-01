// 型定義

// スケジュール上の空き時間
export type FreeTime = {
  start: string; // "14:40"
  end: string; //"15:20"
  durationMinutes: number;
};

// 休息判定に必要な入力
export type RestDecisionInput = {
  // ① 普段の就寝時刻
  usualSleepStart: string; // 例 "23:30"

  // ② 直近の休息終了時刻
  lastRestTime: string | null;   // 今日まだ休息していない場合は null

  // ③ 現在時刻
  currentTime: string;

  // ④ スケジュール上の空き時間
  freeTimes: FreeTime[];
};

// 判定理由
export type RestReasonCode =
  | "REST_RECOMMENDED"
  | "RECENTLY_RESTED"
  | "NO_FREE_TIME"
  | "TOO_LATE"
  | "NO_REST_NEEDED";

// 提案した理由。画面の「なぜこの時間？」に出すので、当てはまったものだけを入れる
export type RestReason =
  | { code: "AFTERNOON_DIP" } // 提案した開始時刻が 13:00〜16:00
  | { code: "FREE_UNTIL"; until: string } // 次の予定まで空いている
  | { code: "NO_NAP_TODAY" } // 今日の仮眠の記録がない
  | { code: "LONG_SINCE_NAP" }; // 前回の仮眠から 120 分以上

// 判定結果
export type RestDecisionResult = {
  shouldRest: boolean;

  // 休息必要度スコア
  needScore: number;

  // 推奨する休息時間
  recommendedMinutes: number | null;

  // 推奨する開始・終了時刻
  recommendedStart: string | null;
  recommendedEnd: string | null;

  reasonCode: RestReasonCode;

  // 提案した理由（提案しないときは空）
  reasons: RestReason[];
};

// 調整可能な判定パラメータ

// 標準の休息時間
const RECOMMENDED_REST_MINUTES = 15;

// 直近の休息
const RECENT_REST_MINUTES = 60; // COTEXTUALISE
const LONG_TIME_SINCE_REST_MINUTES = 120; //

// 就寝前
const NO_REST_BEFORE_SLEEP_MINUTES = 120; // COTEXTUALISE

// 1日の終わり。空き時間がここまで続くときは、後ろに予定がない
const END_OF_DAY_TIME = "24:00";

// 午後の優先時間帯
const PREFERRED_START_MINUTES = 13 * 60; // 13:00
const PREFERRED_END_MINUTES = 16 * 60; // 16:00

// この点数以上なら休息を提案
const REST_RECOMMEND_THRESHOLD = 2;

// 時刻関係の関数
function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

// 日付をまたぐ場合にも対応して時刻差を求める
function minutesBetween(
  start: string,
  end: string,
): number {
  const startMinutes = timeToMinutes(start);
  const endMinutes = timeToMinutes(end);
  let difference = endMinutes - startMinutes;
  if (difference < 0) {
    difference += 24 * 60;
  }
  return difference;
}

// 開始時刻から指定分後の時刻を作る
function addMinutesToTime(
  time: string,
  minutesToAdd: number,
): string {
  const totalMinutes =
    (timeToMinutes(time) + minutesToAdd) %
    (24 * 60);

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  return `${String(hours).padStart(2, "0")}:${String(
    minutes,
  ).padStart(2, "0")}`;
}

// 空き時間関係

// 15分以上休める空き時間だけ取得
function getAvailableFreeTimes(
  freeTimes: FreeTime[],
): FreeTime[] {
  return freeTimes.filter(
    (freeTime) =>
      freeTime.durationMinutes >=
      RECOMMENDED_REST_MINUTES,
  );
}

// 空き時間候補を評価
function calculateFreeTimeScore(
  freeTime: FreeTime,
  currentTime: string,
): number {
  let score = 0;

  const startMinutes = timeToMinutes(freeTime.start);
  const currentMinutes = timeToMinutes(currentTime);

  if (
    startMinutes >= PREFERRED_START_MINUTES &&
    startMinutes <= PREFERRED_END_MINUTES
  ) {
    score += 2;
  }

  // 現在から60分以内に始まるなら優先
  let minutesUntilFreeTime =
    startMinutes - currentMinutes;

  if (minutesUntilFreeTime < 0) {
    minutesUntilFreeTime += 24 * 60;
  }

  if (minutesUntilFreeTime <= 60) {
    score += 1;
  }

  return score;
}

// 最も条件の良い空き時間を選ぶ
function selectBestFreeTime(
  freeTimes: FreeTime[],
  currentTime: string,
): FreeTime | null {
  if (freeTimes.length === 0) {
    return null;
  }
  const scoredFreeTimes = freeTimes.map(
    (freeTime) => ({
      freeTime,
      score: calculateFreeTimeScore(
        freeTime,
        currentTime,
      ),
    }),
  );

  scoredFreeTimes.sort((a, b) => {
    // スコアが高い方を優先
    if (b.score !== a.score) {
      return b.score - a.score;
    }

    // 同点なら早い時間を優先
    return (
      timeToMinutes(a.freeTime.start) -
      timeToMinutes(b.freeTime.start)
    );
  });

  return scoredFreeTimes[0].freeTime;
}

// 休息できない場合の結果

function noRestResult(
  reasonCode: RestReasonCode,
  needScore = 0,
): RestDecisionResult {
  return {
    shouldRest: false,
    needScore,
    recommendedMinutes: null,
    recommendedStart: null,
    recommendedEnd: null,
    reasonCode,
    reasons: [],
  };
}

// 提案した理由を集める。提案するかどうかの判定には使わない
function collectReasons(
  freeTime: FreeTime,
  lastRestTime: string | null,
): RestReason[] {
  const reasons: RestReason[] = [];

  const startMinutes = timeToMinutes(freeTime.start);
  if (
    startMinutes >= PREFERRED_START_MINUTES &&
    startMinutes <= PREFERRED_END_MINUTES
  ) {
    reasons.push({ code: "AFTERNOON_DIP" });
  }

  // 予定がない日は「空いている」と言わない。カレンダーを
  // 連携していないだけで、実際に空いているとは限らないため
  if (freeTime.end !== END_OF_DAY_TIME) {
    reasons.push({ code: "FREE_UNTIL", until: freeTime.end });
  }

  // 必要度スコアが足りて提案に進むのは、今日まだ休んでいないか、
  // 前回から 120 分以上たっているときだけ
  reasons.push({
    code: lastRestTime === null ? "NO_NAP_TODAY" : "LONG_SINCE_NAP",
  });

  return reasons;
}

// メインの休息判定
export function decideRestTiming(
  input: RestDecisionInput,
): RestDecisionResult {
  const { // Extract inputs
    usualSleepStart,
    lastRestTime,
    currentTime,
    freeTimes,
  } = input;

  // STEP 1：仮眠を取れるかの条件確認

  // 15分以上の空き時間があるか
  const availableFreeTimes =
    getAvailableFreeTimes(freeTimes);

  if (availableFreeTimes.length === 0) {
    return noRestResult("NO_FREE_TIME");
  }

  // 就寝までの時間
  const minutesUntilSleep = minutesBetween(
    currentTime,
    usualSleepStart,
  );

  // 就寝2時間前以内なら提案しない
  if (
    minutesUntilSleep <=
    NO_REST_BEFORE_SLEEP_MINUTES
  ) {
    return noRestResult("TOO_LATE");
  }

  // 直近60分以内に休息していたら提案しない
  if (lastRestTime !== null) {
    const minutesSinceLastRest = minutesBetween(
      lastRestTime,
      currentTime,
    );

    if (
      minutesSinceLastRest <
      RECENT_REST_MINUTES
    ) {
      return noRestResult("RECENTLY_RESTED");
    }
  }

  // STEP 2：休息必要度スコア
  let needScore = 0;
  // ① 直近の休息
  if (lastRestTime === null) {
    // 今日まだ休んでいない
    needScore += 1;
  } else {
    const minutesSinceLastRest = minutesBetween(
      lastRestTime,
      currentTime,
    );

    if (
      minutesSinceLastRest >=
      LONG_TIME_SINCE_REST_MINUTES
    ) {
      needScore += 1; // This weightting is wiered
    }
  }

  // ② 現在時刻
  const currentMinutes =
    timeToMinutes(currentTime);

  if (
    currentMinutes >= PREFERRED_START_MINUTES &&
    currentMinutes <= PREFERRED_END_MINUTES
  ) {
    needScore += 1;
  }

  // STEP 3：休息が必要か
  if (needScore < REST_RECOMMEND_THRESHOLD) {
    return noRestResult(
      "NO_REST_NEEDED",
      needScore,
    );
  }

  // STEP 4：最適な空き時間を選ぶ
  const selectedFreeTime =
    selectBestFreeTime(
      availableFreeTimes,
      currentTime,
    );

  if (selectedFreeTime === null) {
    return noRestResult(
      "NO_FREE_TIME",
      needScore,
    );
  }

  // STEP 5：結果を返す
  const recommendedStart =
    selectedFreeTime.start;

  const recommendedEnd = addMinutesToTime(
    recommendedStart,
    RECOMMENDED_REST_MINUTES,
  );

  return {
    shouldRest: true,
    needScore,
    recommendedMinutes:
      RECOMMENDED_REST_MINUTES,
    recommendedStart,
    recommendedEnd,
    reasonCode: "REST_RECOMMENDED",
    reasons: collectReasons(
      selectedFreeTime,
      lastRestTime,
    ),
  };
}