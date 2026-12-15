import { describe, expect, it } from "vitest";
import { DEFAULT_BOUNDARIES, boundaryProblems, wallsForWeek, type BoundariesTemplate } from "./index";

const MELBOURNE = "Australia/Melbourne";
const hours = (w: { start: Date; end: Date }) => (w.end.getTime() - w.start.getTime()) / 3_600_000;

describe("default Boundaries", () => {
  it("are Austin's real day", () => {
    expect(DEFAULT_BOUNDARIES).toEqual({
      timeZone: MELBOURNE,
      wake: "08:00",
      workStart: "09:30",
      workEnd: "17:30",
      screensOff: "17:30",
      sleep: "22:45",
      workDays: [1, 2, 3, 4, 5],
    });
    expect(boundaryProblems(DEFAULT_BOUNDARIES)).toEqual([]);
  });
});

describe("wallsForWeek", () => {
  // Week of Monday 14 Dec 2026 (AEDT, UTC+11)
  const walls = wallsForWeek(DEFAULT_BOUNDARIES, new Date("2026-12-16T00:00:00Z"));
  const onDay = (isoDay: string) =>
    walls.filter((w) => w.start.toLocaleDateString("en-CA", { timeZone: MELBOURNE }) === isoDay);

  it("leaves exactly work hours open on a work day", () => {
    const monday = onDay("2026-12-14");
    expect(monday.map((w) => [w.kind, w.label])).toEqual([
      ["sleep", "Sleep until 8am"],
      ["before-work", "Work starts at 9:30am"],
      ["screens-off", "Screens off after 5:30pm"],
      ["sleep", "Bedtime from 10:45pm"],
    ]);
    // Monday 9:30am to 5:30pm local is not inside any wall
    const workStart = new Date("2026-12-13T22:30:00Z");
    const workEnd = new Date("2026-12-14T06:30:00Z");
    expect(walls.some((w) => w.start < workEnd && w.end > workStart)).toBe(false);
  });

  it("walls off the whole waking weekend day", () => {
    const saturday = onDay("2026-12-19");
    expect(saturday.map((w) => w.kind)).toEqual(["sleep", "day-off", "sleep"]);
    const dayOff = saturday[1];
    expect(dayOff.label).toBe("Weekends are for rest");
    expect(dayOff.start.toISOString()).toBe("2026-12-18T21:00:00.000Z"); // Sat 8am AEDT
    expect(dayOff.end.toISOString()).toBe("2026-12-19T11:45:00.000Z"); // Sat 10:45pm AEDT
  });

  it("covers the whole week with no gaps outside work hours", () => {
    const total = walls.reduce((sum, w) => sum + hours(w), 0);
    expect(total).toBe(168 - 5 * 8);
  });

  it("separates 'after work' from 'screens off' when they differ", () => {
    const template: BoundariesTemplate = { ...DEFAULT_BOUNDARIES, workEnd: "17:00", screensOff: "18:00" };
    const monday = wallsForWeek(template, new Date("2026-12-14T00:00:00Z")).filter(
      (w) => w.start.toLocaleDateString("en-CA", { timeZone: MELBOURNE }) === "2026-12-14",
    );
    expect(monday.map((w) => w.label)).toContain("Work ends at 5pm");
    expect(monday.map((w) => w.label)).toContain("Screens off after 6pm");
  });

  it("names a weekday off by its day", () => {
    const template: BoundariesTemplate = { ...DEFAULT_BOUNDARIES, workDays: [1, 2, 3, 4] };
    const friday = wallsForWeek(template, new Date("2026-12-14T00:00:00Z")).find(
      (w) => w.kind === "day-off" && w.start.toISOString().startsWith("2026-12-17T21"),
    );
    expect(friday?.label).toBe("Friday is a day off");
  });

  it("keeps local times right across the April daylight-saving change", () => {
    // Clocks go back 3am → 2am on Sunday 5 April 2026
    const week = wallsForWeek(DEFAULT_BOUNDARIES, new Date("2026-04-01T00:00:00Z"));
    const sundayNight = week.find((w) => w.start.toISOString() === "2026-04-04T13:00:00.000Z"); // Sun 00:00 AEDT
    expect(sundayNight?.label).toBe("Sleep until 8am");
    expect(sundayNight?.end.toISOString()).toBe("2026-04-04T22:00:00.000Z"); // Sun 8am AEST
    expect(hours(sundayNight!)).toBe(9);
    const total = week.reduce((sum, w) => sum + hours(w), 0);
    expect(total).toBe(169 - 5 * 8);
  });

  it("keeps local times right across the October daylight-saving change", () => {
    const week = wallsForWeek(DEFAULT_BOUNDARIES, new Date("2026-10-01T00:00:00Z"));
    const total = week.reduce((sum, w) => sum + hours(w), 0);
    expect(total).toBe(167 - 5 * 8);
  });
});

describe("boundaryProblems", () => {
  const withTimes = (overrides: Partial<BoundariesTemplate>) => boundaryProblems({ ...DEFAULT_BOUNDARIES, ...overrides });

  it("rejects work ending after bedtime", () => {
    expect(withTimes({ workEnd: "23:00", screensOff: "23:00" })).toContain("Work has to end before bedtime.");
  });

  it("rejects screens off after bedtime", () => {
    expect(withTimes({ screensOff: "23:30" })).toContain("Screens off has to come before bedtime.");
  });

  it("rejects work starting before you wake", () => {
    expect(withTimes({ workStart: "07:00" })).toContain("Work can't start before you wake up.");
  });

  it("rejects work ending before it starts", () => {
    expect(withTimes({ workEnd: "09:00" })).toContain("Work has to end after it starts.");
  });

  it("rejects screens off before work ends", () => {
    expect(withTimes({ screensOff: "17:00" })).toContain("Work has to end before screens off.");
  });

  it("needs at least one work day", () => {
    expect(withTimes({ workDays: [] })).toContain("Pick at least one work day.");
  });

  it("rejects badly formed times", () => {
    expect(withTimes({ wake: "8am" })).toContain("Wake time doesn't look like a time.");
  });
});
