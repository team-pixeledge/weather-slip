// How many errors this process may send to Sentry (app/lib/sentry.server.ts).
//
// Sentry's free plan has 5,000 errors a month, shared with Store Performance
// Monitor, and offers no per-key rate limit. In Nov 2026 the Neon database
// ran out of compute hours; every worker round and every web request then
// failed with the same "can't reach database" error, and the month's quota was
// gone in days. So the cap lives here, per process:
//
// - the same error (name + message, digits ignored) is sent at most once per
//   REPEAT_WINDOW_MS; repeats are counted and reported with the next send;
// - whatever the errors, at most HOURLY_CAP events an hour and DAILY_CAP a day.
//
// Two containers (web + worker) × DAILY_CAP × 31 days stays under 5,000.

export const REPEAT_WINDOW_MS = 60 * 60_000;
export const HOURLY_CAP = 20;
export const DAILY_CAP = 60;
const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const MAX_KEYS = 500;

export type BudgetDecision = { send: true; repeats: number } | { send: false };

/** Groups the same error: "Job 123 failed" and "Job 456 failed" are one. */
export function errorFingerprint(err: Error): string {
  return `${err.name}: ${err.message}`.replace(/\d+/g, "#").slice(0, 300);
}

export class SentryBudget {
  private seen = new Map<string, { lastSentAt: number; repeats: number }>();
  private hourStart = 0;
  private hourCount = 0;
  private dayStart = 0;
  private dayCount = 0;

  decide(fingerprint: string, now = Date.now()): BudgetDecision {
    const prev = this.seen.get(fingerprint);
    if (prev && now - prev.lastSentAt < REPEAT_WINDOW_MS) {
      prev.repeats++;
      return { send: false };
    }

    if (now - this.hourStart >= HOUR) {
      this.hourStart = now;
      this.hourCount = 0;
    }
    if (now - this.dayStart >= DAY) {
      this.dayStart = now;
      this.dayCount = 0;
    }
    if (this.hourCount >= HOURLY_CAP || this.dayCount >= DAILY_CAP) {
      if (prev) prev.repeats++;
      return { send: false };
    }

    this.hourCount++;
    this.dayCount++;
    const repeats = prev?.repeats ?? 0;
    this.seen.delete(fingerprint); // re-insert so the map stays in last-sent order
    this.seen.set(fingerprint, { lastSentAt: now, repeats: 0 });
    if (this.seen.size > MAX_KEYS) this.seen.delete(this.seen.keys().next().value!);
    return { send: true, repeats };
  }
}
