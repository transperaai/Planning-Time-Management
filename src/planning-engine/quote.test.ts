import { describe, expect, it } from "vitest";
import { DEFAULT_BOUNDARIES } from "./boundaries";
import { bufferedMinutes, DEFAULT_CAPACITY } from "./capacity";
import { dailyCapacity, type Commitment } from "./gate";
import { quote, quoteBreakdown, quoteDateShort, quoteSentence } from "./quote";

const at = (iso: string) => new Date(iso);
const days = (now: string, until: string, busy: { start: Date; end: Date }[] = [], settings = DEFAULT_CAPACITY) =>
  dailyCapacity({ boundaries: DEFAULT_BOUNDARIES, settings, busy, now: at(now), until });
const promised = (minutes: number, date: string): Commitment => ({ id: date + minutes, title: "x", minutes, date, kind: "ready" });

// Defaults: 5h Focus a day less 10% weekly buffer = 4h 30m (270m) a work day.

describe("quote", () => {
  it("10 hours: 15h with buffer, finishing on the 4th work day", () => {
    // Mon 14 Dec 2026, before work.
    const q = quote({ needMinutes: bufferedMinutes(600, 150), days: days("2026-12-14T08:00:00+11:00", "2027-01-31"), commitments: [] });
    expect(q).toMatchObject({ found: true, date: "2026-12-17", needMinutes: 900, workDays: 4, perDayMinutes: 270 });
    if (!q.found) throw new Error();
    expect(quoteDateShort(q.date)).toBe("Thu 17 Dec");
    expect(quoteBreakdown(q)).toBe("15h with buffer, about 4h 30m a day free after your current commitments");
    expect(quoteSentence(q.date)).toBe("I can have that to you by Thursday 17 December.");
  });

  it("skips weekends: asked on Friday afternoon, it lands the next week", () => {
    // Fri 18 Dec, 4pm: 1h 30m of work time left today → 81m plannable.
    const q = quote({ needMinutes: 300, days: days("2026-12-18T16:00:00+11:00", "2027-01-31"), commitments: [] });
    // Fri 81 + Mon 270 = 351 ≥ 300
    expect(q).toMatchObject({ found: true, date: "2026-12-21" });
  });

  it("never finishes on a weekend, even when the work would fit by Friday's end", () => {
    const q = quote({ needMinutes: 270, days: days("2026-12-18T08:00:00+11:00", "2027-01-31"), commitments: [] });
    expect(q).toMatchObject({ found: true, date: "2026-12-18" });
  });

  it("a full week pushes the date out", () => {
    // Meetings fill every work day of the week of 14 Dec.
    const busy = [14, 15, 16, 17, 18].map((d) => ({ start: at(`2026-12-${d}T09:00:00+11:00`), end: at(`2026-12-${d}T18:00:00+11:00`) }));
    const q = quote({ needMinutes: 60, days: days("2026-12-14T08:00:00+11:00", "2027-01-31", busy), commitments: [] });
    expect(q).toMatchObject({ found: true, date: "2026-12-21", workDays: 1 });
  });

  it("already-committed work comes first", () => {
    const q = quote({
      needMinutes: 270,
      days: days("2026-12-14T08:00:00+11:00", "2027-01-31"),
      commitments: [promised(540, "2026-12-15"), promised(270, "2026-12-17")],
    });
    // Mon–Tue go to the first promise, Wed to this, Thu to the second promise.
    expect(q).toMatchObject({ found: true, date: "2026-12-16" });
    // One more hour and Wednesday is too tight without squeezing Thursday's promise.
    expect(quote({ needMinutes: 330, days: days("2026-12-14T08:00:00+11:00", "2027-01-31"), commitments: [promised(540, "2026-12-15"), promised(270, "2026-12-17")] })).toMatchObject({ date: "2026-12-18" });
  });

  it("a start date: no work before it, and earlier promises that spill over come first", () => {
    const d = days("2026-12-14T08:00:00+11:00", "2027-01-31");
    expect(quote({ needMinutes: 270, days: d, commitments: [], startDate: "2026-12-16" })).toMatchObject({ date: "2026-12-16" });
    // 810m due Tue but only 540 before Wed: 270 spills onto Wed.
    expect(quote({ needMinutes: 270, days: d, commitments: [promised(810, "2026-12-15")], startDate: "2026-12-16" })).toMatchObject({ date: "2026-12-17" });
  });

  it("weeks without public holidays count every weekday", () => {
    // 5 weeks of nothing but work days, Mon 4 Jan – Fri 5 Feb 2027.
    const q = quote({ needMinutes: 25 * 270, days: days("2027-01-04T08:00:00+11:00", "2027-03-31"), commitments: [] });
    expect(q).toMatchObject({ found: true, date: "2027-02-05", workDays: 25 });
  });

  it("is right across the end of daylight saving (Sun 4 Apr 2027 in Melbourne)", () => {
    // Fri 2 Apr is AEDT (+11), Mon 5 Apr is AEST (+10). Work hours stay 9:30–5:30 local.
    const d = days("2027-04-02T08:00:00+11:00", "2027-04-30");
    expect(d.slice(0, 4).map((x) => [x.date, x.minutes])).toEqual([
      ["2027-04-02", 270],
      ["2027-04-03", 0],
      ["2027-04-04", 0],
      ["2027-04-05", 270],
    ]);
    // A meeting 9:30–17:00 local on Mon 5 Apr (AEST) leaves 30m.
    const busy = [{ start: at("2027-04-05T09:30:00+10:00"), end: at("2027-04-05T17:00:00+10:00") }];
    expect(days("2027-04-02T08:00:00+11:00", "2027-04-30", busy)[3].minutes).toBe(27);
    expect(quote({ needMinutes: 540, days: d, commitments: [] })).toMatchObject({ date: "2027-04-05" });
  });

  it("says so when nothing fits in range", () => {
    expect(quote({ needMinutes: 100_000, days: days("2026-12-14T08:00:00+11:00", "2027-01-31"), commitments: [] })).toEqual({ found: false, needMinutes: 100_000 });
  });
});
