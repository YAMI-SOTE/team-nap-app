import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { describeTime, isMuted } from "./notifications.service.js";

describe("isMuted", () => {
  const allOn = {
    notifyNapEnd: true,
    notifyTeamNapSuggestion: true,
    notifyWakeSupport: true,
  };
  const allOff = {
    notifyNapEnd: false,
    notifyTeamNapSuggestion: false,
    notifyWakeSupport: false,
  };

  it("delivers everything when the switches are on or never set", () => {
    for (const kind of ["nap_ended", "team_nap_suggestion", "rest_request", "wake_request"] as const) {
      assert.equal(isMuted(kind, allOn), false);
      assert.equal(isMuted(kind, null), false);
    }
  });

  it("mutes only the kinds that belong to the switch", () => {
    const teamOff = { ...allOn, notifyTeamNapSuggestion: false };
    assert.equal(isMuted("team_nap_suggestion", teamOff), true);
    assert.equal(isMuted("rest_request", teamOff), true);
    assert.equal(isMuted("wake_request", teamOff), false);
    assert.equal(isMuted("nap_ended", teamOff), false);

    assert.equal(isMuted("wake_request", { ...allOn, notifyWakeSupport: false }), true);
    assert.equal(isMuted("nap_ended", { ...allOn, notifyNapEnd: false }), true);
  });

  it("never mutes kinds that have no switch", () => {
    for (const kind of ["welcome", "weekly_review", "member_joined"] as const) {
      assert.equal(isMuted(kind, allOff), false);
    }
  });
});

describe("describeTime", () => {
  const now = new Date("2026-09-03T12:00:00");

  it("labels the last minute as たった今", () => {
    assert.equal(
      describeTime(new Date("2026-09-03T11:59:30"), now).timestamp,
      "たった今",
    );
  });

  it("labels minutes, hours and days back", () => {
    assert.equal(
      describeTime(new Date("2026-09-03T11:38:00"), now).timestamp,
      "22分前",
    );
    assert.equal(
      describeTime(new Date("2026-09-03T09:00:00"), now).timestamp,
      "3時間前",
    );
    assert.equal(
      describeTime(new Date("2026-09-01T12:00:00"), now).timestamp,
      "2日前",
    );
  });

  it("falls back to a date once older than a week", () => {
    assert.equal(
      describeTime(new Date("2026-08-20T12:00:00"), now).timestamp,
      "2026/8/20",
    );
  });

  it("groups by the server-local calendar day, not a 24h window", () => {
    assert.equal(describeTime(new Date("2026-09-03T00:05:00"), now).group, "today");
    assert.equal(
      describeTime(new Date("2026-09-02T23:55:00"), now).group,
      "earlier",
    );
  });

  it("never returns a negative label for a clock-skewed future time", () => {
    assert.equal(
      describeTime(new Date("2026-09-03T12:00:30"), now).timestamp,
      "たった今",
    );
  });
});
