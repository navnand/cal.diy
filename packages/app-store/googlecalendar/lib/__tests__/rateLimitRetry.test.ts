import { describe, expect, it, vi } from "vitest";
import { isGoogleRateLimit, withGoogleRateLimitRetry } from "../rateLimitRetry";

const rateLimited = Object.assign(new Error("Rate Limit Exceeded"), {
  code: 403,
  errors: [{ reason: "rateLimitExceeded" }],
});

describe("isGoogleRateLimit", () => {
  it("spots rate limits", () => {
    expect(isGoogleRateLimit(rateLimited)).toBe(true);
    expect(isGoogleRateLimit({ code: 429 })).toBe(true);
    expect(isGoogleRateLimit({ code: "403", errors: [{ reason: "userRateLimitExceeded" }] })).toBe(true);
    expect(
      isGoogleRateLimit({
        response: { status: 403, data: { error: { errors: [{ reason: "rateLimitExceeded" }] } } },
      })
    ).toBe(true);
  });

  it("leaves other errors alone", () => {
    expect(isGoogleRateLimit({ code: 403, errors: [{ reason: "forbidden" }], message: "Forbidden" })).toBe(
      false
    );
    expect(isGoogleRateLimit({ code: 404 })).toBe(false);
    expect(isGoogleRateLimit(new Error("network down"))).toBe(false);
    expect(isGoogleRateLimit(null)).toBe(false);
  });
});

describe("withGoogleRateLimitRetry", () => {
  const sleep = vi.fn(async () => {});

  it("retries a rate-limited call until it works", async () => {
    const call = vi
      .fn()
      .mockRejectedValueOnce(rateLimited)
      .mockRejectedValueOnce(rateLimited)
      .mockResolvedValue("ok");
    await expect(withGoogleRateLimitRetry(call, { delaysMs: [1, 2, 3], sleep })).resolves.toBe("ok");
    expect(call).toHaveBeenCalledTimes(3);
  });

  it("gives up after the last wait", async () => {
    const call = vi.fn().mockRejectedValue(rateLimited);
    await expect(withGoogleRateLimitRetry(call, { delaysMs: [1, 2], sleep })).rejects.toBe(rateLimited);
    expect(call).toHaveBeenCalledTimes(3);
  });

  it("doesn't retry other errors", async () => {
    const other = Object.assign(new Error("Not Found"), { code: 404 });
    const call = vi.fn().mockRejectedValue(other);
    await expect(withGoogleRateLimitRetry(call, { delaysMs: [1, 2], sleep })).rejects.toBe(other);
    expect(call).toHaveBeenCalledTimes(1);
  });
});
