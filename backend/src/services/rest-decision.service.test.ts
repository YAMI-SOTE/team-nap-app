import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { decideRestTiming } from "./rest-decision.service.js";

describe("decideRestTiming", () => {
  // ① 今日まだ休息していない + 午後の推奨時間帯
  it("今日まだ休息しておらず午後の推奨時間帯なら休息を提案する", () => {
    const result = decideRestTiming({
      usualSleepStart: "23:30",
      lastRestTime: null,
      currentTime: "14:30",
      freeTimes: [
        {
          start: "14:40",
          end: "15:20",
          durationMinutes: 40,
        },
      ],
    });

    assert.equal(result.shouldRest, true);
    assert.equal(result.needScore, 2);
    assert.equal(result.reasonCode, "REST_RECOMMENDED");
    assert.equal(result.recommendedStart, "14:40");
    assert.equal(result.recommendedEnd, "14:55");
    assert.equal(result.recommendedMinutes, 15);
  });

  // ② 前回休息から長時間経過 + 午後の推奨時間帯
  it("前回休息から120分以上経過し午後なら休息を提案する", () => {
    const result = decideRestTiming({
      usualSleepStart: "23:30",
      lastRestTime: "12:00",
      currentTime: "14:30",
      freeTimes: [
        {
          start: "14:40",
          end: "15:20",
          durationMinutes: 40,
        },
      ],
    });

    assert.equal(result.shouldRest, true);
    assert.equal(result.needScore, 2);
    assert.equal(result.reasonCode, "REST_RECOMMENDED");
  });

  // ③ 休息した直後
  it("直近60分以内に休息していたら提案しない", () => {
    const result = decideRestTiming({
      usualSleepStart: "23:30",
      lastRestTime: "14:20",
      currentTime: "14:30",
      freeTimes: [
        {
          start: "14:40",
          end: "15:20",
          durationMinutes: 40,
        },
      ],
    });

    assert.equal(result.shouldRest, false);
    assert.equal(result.reasonCode, "RECENTLY_RESTED");
    assert.equal(result.recommendedStart, null);
  });

  // ④ 就寝直前
  it("就寝2時間前以内なら提案しない", () => {
    const result = decideRestTiming({
      usualSleepStart: "23:30",
      lastRestTime: "18:00",
      currentTime: "22:30",
      freeTimes: [
        {
          start: "22:40",
          end: "23:10",
          durationMinutes: 30,
        },
      ],
    });

    assert.equal(result.shouldRest, false);
    assert.equal(result.reasonCode, "TOO_LATE");
  });

  // ⑤ 空き時間なし
  it("15分以上の空き時間がなければ提案しない", () => {
    const result = decideRestTiming({
      usualSleepStart: "23:30",
      lastRestTime: "12:00",
      currentTime: "14:30",
      freeTimes: [
        {
          start: "14:40",
          end: "14:50",
          durationMinutes: 10,
        },
      ],
    });

    assert.equal(result.shouldRest, false);
    assert.equal(result.reasonCode, "NO_FREE_TIME");
  });

  // ⑥ 複数の空き時間候補
  it("複数の候補から午後かつ現在時刻に近い空き時間を選択する", () => {
    const result = decideRestTiming({
      usualSleepStart: "23:30",
      lastRestTime: null,
      currentTime: "14:00",
      freeTimes: [
        {
          start: "17:00",
          end: "18:00",
          durationMinutes: 60,
        },
        {
          start: "14:30",
          end: "15:00",
          durationMinutes: 30,
        },
        {
          start: "19:00",
          end: "20:00",
          durationMinutes: 60,
        },
      ],
    });

    assert.equal(result.shouldRest, true);
    assert.equal(result.needScore, 2);
    assert.equal(result.reasonCode, "REST_RECOMMENDED");
    assert.equal(result.recommendedStart, "14:30");
    assert.equal(result.recommendedEnd, "14:45");
    assert.equal(result.recommendedMinutes, 15);
  });

  // ⑦ 休息必要度が不足
  it("午後以外で休息必要度が不足していれば提案しない", () => {
    const result = decideRestTiming({
      usualSleepStart: "23:30",
      lastRestTime: null,
      currentTime: "10:00",
      freeTimes: [
        {
          start: "10:30",
          end: "11:00",
          durationMinutes: 30,
        },
      ],
    });

    assert.equal(result.shouldRest, false);
    assert.equal(result.needScore, 1);
    assert.equal(result.reasonCode, "NO_REST_NEEDED");
    assert.deepEqual(result.reasons, []);
  });

  // ⑧ 提案した理由
  it("当てはまった理由だけを返す", () => {
    const result = decideRestTiming({
      usualSleepStart: "23:30",
      lastRestTime: null,
      currentTime: "14:20",
      freeTimes: [
        { start: "14:30", end: "15:00", durationMinutes: 30 },
      ],
    });

    assert.deepEqual(result.reasons, [
      { code: "AFTERNOON_DIP" },
      { code: "FREE_UNTIL", until: "15:00" },
      { code: "NO_NAP_TODAY" },
    ]);
  });

  it("後ろに予定がなければ、空いていることを理由にしない", () => {
    const result = decideRestTiming({
      usualSleepStart: "23:30",
      lastRestTime: "11:00",
      currentTime: "14:20",
      freeTimes: [
        { start: "14:20", end: "24:00", durationMinutes: 580 },
      ],
    });

    assert.deepEqual(result.reasons, [
      { code: "AFTERNOON_DIP" },
      { code: "LONG_SINCE_NAP" },
    ]);
  });

  it("提案が夕方になったら、昼過ぎを理由にしない", () => {
    const result = decideRestTiming({
      usualSleepStart: "23:30",
      lastRestTime: null,
      currentTime: "15:30",
      freeTimes: [
        { start: "17:00", end: "18:00", durationMinutes: 60 },
      ],
    });

    assert.equal(result.recommendedStart, "17:00");
    assert.deepEqual(result.reasons, [
      { code: "FREE_UNTIL", until: "18:00" },
      { code: "NO_NAP_TODAY" },
    ]);
  });
});