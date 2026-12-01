import { describe, expect, it } from "vitest";
import { DAILY_CAP, errorFingerprint, HOURLY_CAP, REPEAT_WINDOW_MS, SentryBudget } from "../app/lib/sentry-budget";

const MIN = 60_000;
const HOUR = 60 * MIN;

describe("errorFingerprint", () => {
  it("groups messages that differ only in numbers", () => {
    expect(errorFingerprint(new Error("Job 123 failed"))).toBe(errorFingerprint(new Error("Job 456 failed")));
  });
  it("keeps different errors apart", () => {
    expect(errorFingerprint(new Error("a"))).not.toBe(errorFingerprint(new TypeError("a")));
  });
});

describe("SentryBudget", () => {
  it("sends the same error once per window and reports the repeats with the next send", () => {
    const b = new SentryBudget();
    const t = 1_000_000_000;
    expect(b.decide("db down", t)).toEqual({ send: true, repeats: 0 });
    expect(b.decide("db down", t + MIN)).toEqual({ send: false });
    expect(b.decide("db down", t + 2 * MIN)).toEqual({ send: false });
    expect(b.decide("db down", t + REPEAT_WINDOW_MS)).toEqual({ send: true, repeats: 2 });
  });

  it("caps distinct errors per hour", () => {
    const b = new SentryBudget();
    const t = 1_000_000_000;
    for (let i = 0; i < HOURLY_CAP; i++) expect(b.decide(`e${i}`, t).send).toBe(true);
    expect(b.decide("one more", t).send).toBe(false);
    expect(b.decide("one more", t + HOUR).send).toBe(true);
  });

  it("caps a whole day of a steady stream of distinct errors (worst case under the free plan)", () => {
    const b = new SentryBudget();
    const t = 1_000_000_000;
    let sent = 0;
    for (let i = 0; i < 24 * 60; i++) if (b.decide(`e${i}`, t + i * MIN).send) sent++;
    expect(sent).toBe(DAILY_CAP);
    expect(2 * DAILY_CAP * 31).toBeLessThan(5_000);
  });
});
