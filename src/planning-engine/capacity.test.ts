import { describe, expect, it } from "vitest";
import { DEFAULT_BOUNDARIES } from "./boundaries";
import {
  bufferedMinutes,
  capacityProblems,
  DEFAULT_CAPACITY,
  formatBufferedEstimate,
  formatHours,
  weekCapacity,
  type WeekCapacityInput,
} from "./capacity";

// Melbourne is UTC+11 in December. Week of Mon 14 Dec 2026; work 9:30–17:30, Mon–Fri.
const at = (local: string) => new Date(`${local}+11:00`);
const range = (from: string, to: string) => ({ start: at(from), end: at(to) });
const base: WeekCapacityInput = {
  boundaries: DEFAULT_BOUNDARIES,
  settings: DEFAULT_CAPACITY,
  weekOf: at("2026-12-16T12:00:00"),
  busy: [],
  scheduled: [],
  now: at("2026-12-13T12:00:00"), // the Sunday before, so the whole week counts
};

describe("Buffer", () => {
  it("pads every Estimate, 1.5× by default", () => {
    expect(bufferedMinutes(60, 150)).toBe(90);
    expect(bufferedMinutes(120, 150)).toBe(180);
    expect(formatBufferedEstimate(60, 150)).toBe("1h (1h 30m with buffer)");
  });

  it("rounds up to the next 5 minutes", () => {
    expect(bufferedMinutes(45, 150)).toBe(70); // 67.5
    expect(bufferedMinutes(10, 130)).toBe(15); // 13
  });

  it("follows a changed Buffer", () => {
    expect(bufferedMinutes(60, 100)).toBe(60);
    expect(formatBufferedEstimate(60, 100)).toBe("1h");
    expect(bufferedMinutes(60, 200)).toBe(120);
    expect(bufferedMinutes(60, 300)).toBe(180);
  });

  it("keeps settings in sensible ranges", () => {
    expect(capacityProblems(DEFAULT_CAPACITY)).toEqual([]);
    expect(capacityProblems({ ...DEFAULT_CAPACITY, bufferPercent: 90 })).toEqual(["Buffer needs to be between 1.0× and 3.0×."]);
    expect(capacityProblems({ ...DEFAULT_CAPACITY, bufferPercent: 310 })).toHaveLength(1);
    expect(capacityProblems({ ...DEFAULT_CAPACITY, focusMinutesPerDay: 0 })).toHaveLength(1);
    expect(capacityProblems({ ...DEFAULT_CAPACITY, weeklyBufferPercent: 60 })).toHaveLength(1);
  });
});

describe("weekCapacity", () => {
  it("a week with no meetings: 5 Focus hours a day, less 10% held back", () => {
    expect(weekCapacity(base)).toEqual({ focusMinutes: 25 * 60, weeklyBufferMinutes: 150, scheduledMinutes: 0, leftMinutes: 25 * 60 - 150 });
  });

  it("a day with heavy meetings only counts the free work time", () => {
    // Wednesday: 9:30–12:00 and 12:30–16:30 meetings, plus an overlapping one. Free: 12:00–12:30 and 16:30–17:30 = 1h30.
    const busy = [
      range("2026-12-16T09:00:00", "2026-12-16T12:00:00"),
      range("2026-12-16T12:30:00", "2026-12-16T16:30:00"),
      range("2026-12-16T13:00:00", "2026-12-16T14:00:00"),
      range("2026-12-19T10:00:00", "2026-12-19T15:00:00"), // Saturday: not a work day, no effect
    ];
    const c = weekCapacity({ ...base, busy });
    expect(c.focusMinutes).toBe(4 * 300 + 90);
  });

  it("a day with a short meeting still caps at the Focus hours", () => {
    const c = weekCapacity({ ...base, busy: [range("2026-12-15T10:00:00", "2026-12-15T11:00:00")] });
    expect(c.focusMinutes).toBe(25 * 60); // 7h free on Tuesday, but only 5h count
  });

  it("subtracts Scheduled blocks, already padded", () => {
    const c = weekCapacity({ ...base, scheduled: [range("2026-12-15T10:00:00", "2026-12-15T11:30:00"), range("2026-12-17T14:00:00", "2026-12-17T17:00:00")] });
    expect(c.scheduledMinutes).toBe(270);
    expect(c.leftMinutes).toBe(1500 - 270 - 150);
  });

  it("rounds the weekly buffer to the nearest 15 minutes", () => {
    const withSettings = (focusMinutesPerDay: number, weeklyBufferPercent: number) =>
      weekCapacity({ ...base, settings: { ...DEFAULT_CAPACITY, focusMinutesPerDay, weeklyBufferPercent } }).weeklyBufferMinutes;
    expect(withSettings(300, 10)).toBe(150); // 1500m × 10% = 150, exact
    expect(withSettings(270, 10)).toBe(135); // 1350m × 10% = 135, exact
    expect(withSettings(298, 10)).toBe(150); // 1490m × 10% = 149 → 150
    expect(withSettings(300, 7)).toBe(105); // 1500m × 7% = 105, exact
    expect(withSettings(292, 10)).toBe(150); // 1460m × 10% = 146 → 150
    expect(withSettings(284, 10)).toBe(135); // 1420m × 10% = 142 → 135
    expect(withSettings(300, 0)).toBe(0);
  });

  it("only counts what's left of the week", () => {
    const now = at("2026-12-16T15:30:00"); // Wednesday afternoon
    const c = weekCapacity({
      ...base,
      now,
      scheduled: [range("2026-12-14T10:00:00", "2026-12-14T11:00:00"), range("2026-12-16T15:00:00", "2026-12-16T16:00:00")],
    });
    // Wed 2h (15:30–17:30) + Thu 5h + Fri 5h
    expect(c.focusMinutes).toBe(120 + 600);
    // Monday's block is gone; only the last 30m of Wednesday's counts
    expect(c.scheduledMinutes).toBe(30);
  });

  it("can go negative when the week is over-booked", () => {
    const c = weekCapacity({ ...base, settings: { ...DEFAULT_CAPACITY, focusMinutesPerDay: 60 }, scheduled: [range("2026-12-14T09:30:00", "2026-12-14T17:30:00")] });
    expect(c.leftMinutes).toBe(300 - 480 - 30);
    expect(formatHours(c.leftMinutes)).toBe("3h 30m");
    expect(formatHours(0)).toBe("0h");
  });
});
