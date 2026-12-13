import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildPasswordResetMail } from "./password-reset-mail.js";

describe("buildPasswordResetMail", () => {
  const token = "abc_DEF-123";

  it("links to the web reset screen when the app URL is known", () => {
    const mail = buildPasswordResetMail({
      to: "user@example.com",
      token,
      ttlMinutes: 60,
      appWebUrl: "https://teamnap.example.com/",
    });
    const link = "https://teamnap.example.com/forgot-password?token=abc_DEF-123";
    assert.equal(mail.to, "user@example.com");
    assert.ok(mail.text.includes(link), "text has the link (trailing / trimmed)");
    assert.ok(mail.html.includes(`href="${link}"`), "html has the button link");
    assert.ok(mail.text.includes("60分"));
  });

  it("falls back to the code only without an app URL", () => {
    const mail = buildPasswordResetMail({ to: "u@example.com", token, ttlMinutes: 15 });
    assert.ok(!mail.html.includes("href="));
    assert.ok(!mail.text.includes("http"));
    assert.ok(mail.text.includes(token));
    assert.ok(mail.html.includes(token));
    assert.ok(mail.text.includes("15分"));
  });
});
