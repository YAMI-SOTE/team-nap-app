import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { NextFunction, Request, Response } from "express";

import { parseAcceptLanguage } from "./locale.js";
import { ERROR_MESSAGES } from "./messages.js";
import { HttpError } from "../lib/http-error.js";
import { errorHandler } from "../middleware/error.middleware.js";
import { jstDateLabelFromISO, jstTodayLabel } from "../lib/datetime.js";

describe("parseAcceptLanguage", () => {
  it("defaults to ja when the header is missing or unsupported", () => {
    assert.equal(parseAcceptLanguage(undefined), "ja");
    assert.equal(parseAcceptLanguage(""), "ja");
    assert.equal(parseAcceptLanguage("fr-FR,de;q=0.8"), "ja");
  });

  it("matches on the base language tag", () => {
    assert.equal(parseAcceptLanguage("en-US"), "en");
    assert.equal(parseAcceptLanguage("ja-JP"), "ja");
    assert.equal(parseAcceptLanguage("EN-gb"), "en");
  });

  it("honours q-values, then header order", () => {
    assert.equal(parseAcceptLanguage("ja;q=0.5,en;q=0.9"), "en");
    assert.equal(parseAcceptLanguage("fr,en;q=0.9,ja;q=0.8"), "en");
    assert.equal(parseAcceptLanguage("en,ja"), "en");
    assert.equal(parseAcceptLanguage("en;q=0,ja"), "ja");
  });
});

describe("ERROR_MESSAGES", () => {
  it("has non-empty text in every language for every code", () => {
    for (const [code, byLocale] of Object.entries(ERROR_MESSAGES)) {
      for (const [locale, text] of Object.entries(byLocale)) {
        assert.ok(text.trim().length > 0, `${code}.${locale} is empty`);
      }
    }
  });
});

/** Run `errorHandler` against a fake request and capture the JSON body. */
function handle(err: unknown, locale?: "ja" | "en") {
  let status = 0;
  let body: Record<string, unknown> = {};
  const res = {
    status(code: number) {
      status = code;
      return this;
    },
    json(payload: Record<string, unknown>) {
      body = payload;
      return this;
    },
  } as unknown as Response;
  const originalError = console.error;
  console.error = () => {};
  try {
    errorHandler(err, { locale } as Request, res, (() => {}) as NextFunction);
  } finally {
    console.error = originalError;
  }
  return { status, body };
}

describe("errorHandler localization", () => {
  it("renders a coded error in the request's language, with its code", () => {
    const err = HttpError.coded(401, "invalid_credentials");
    assert.deepEqual(handle(err, "en"), {
      status: 401,
      body: {
        error: "Incorrect email address or password.",
        code: "invalid_credentials",
      },
    });
    assert.equal(
      handle(err, "ja").body.error,
      "メールアドレスまたはパスワードが正しくありません",
    );
  });

  it("gives the default helper messages a code", () => {
    assert.deepEqual(handle(HttpError.notFound(), "en").body, {
      error: "Not found.",
      code: "not_found",
    });
  });

  it("passes free-text (not yet migrated) messages through unchanged", () => {
    const { body } = handle(HttpError.notFound("メンバーが見つかりません"), "en");
    assert.deepEqual(body, { error: "メンバーが見つかりません" });
  });

  it("localizes the generic 500 and falls back to ja without a locale", () => {
    assert.equal(handle(new Error("boom"), "en").body.error, "Something went wrong on our side.");
    assert.equal(handle(new Error("boom")).body.error, "サーバーエラーが発生しました");
  });
});

describe("date labels", () => {
  // 2026-11-27 is a Friday (in JST at 03:00Z).
  const date = new Date("2026-11-27T03:00:00Z");

  it("keeps the Japanese format by default", () => {
    assert.equal(jstTodayLabel(date), "11月27日 (金)");
    assert.equal(jstDateLabelFromISO("2026-11-27"), "11月27日 (金)");
  });

  it("renders English labels", () => {
    assert.equal(jstTodayLabel(date, "en"), "Fri, Nov 27");
    assert.equal(jstDateLabelFromISO("2026-11-27", "en"), "Fri, Nov 27");
  });
});
