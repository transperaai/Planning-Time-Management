import { describe, expect, it } from "vitest";
import { DEFAULT_BOUNDARIES, checkPlacement, type BoundariesTemplate } from "./index";

// Week of Monday 14 Dec 2026, Melbourne is UTC+11.
const local = (isoLocal: string) => new Date(`${isoLocal}+11:00`);
const slot = (start: string, minutes: number) => ({
  start: local(start),
  end: new Date(local(start).getTime() + minutes * 60_000),
});

describe("checkPlacement", () => {
  it("allows a block inside work hours", () => {
    expect(checkPlacement(DEFAULT_BOUNDARIES, slot("2026-12-17T14:00:00", 45))).toEqual({ allowed: true });
  });

  it("allows a block that ends exactly when work ends", () => {
    expect(checkPlacement(DEFAULT_BOUNDARIES, slot("2026-12-17T16:30:00", 60))).toEqual({ allowed: true });
  });

  it("refuses an evening block and names the boundary", () => {
    const result = checkPlacement(DEFAULT_BOUNDARIES, slot("2026-12-17T18:00:00", 30));
    expect(result).toMatchObject({ allowed: false, reason: "Screens off after 5:30pm", overrideKind: "weekday-wall" });
  });

  it("refuses a block that runs past the end of work", () => {
    const result = checkPlacement(DEFAULT_BOUNDARIES, slot("2026-12-17T17:00:00", 60));
    expect(result).toMatchObject({ allowed: false, reason: "Screens off after 5:30pm" });
  });

  it("refuses a block that starts before work", () => {
    const result = checkPlacement(DEFAULT_BOUNDARIES, slot("2026-12-17T09:00:00", 60));
    expect(result).toMatchObject({ allowed: false, reason: "Work starts at 9:30am", overrideKind: "weekday-wall" });
  });

  it("flags a weekend placement as a weekend override", () => {
    const result = checkPlacement(DEFAULT_BOUNDARIES, slot("2026-12-19T10:00:00", 60));
    expect(result).toMatchObject({ allowed: false, reason: "Weekends are for rest", overrideKind: "weekend" });
  });

  it("treats a weekday off as a weekday wall", () => {
    const fourDays: BoundariesTemplate = { ...DEFAULT_BOUNDARIES, workDays: [1, 2, 3, 4] };
    const result = checkPlacement(fourDays, slot("2026-12-18T10:00:00", 60));
    expect(result).toMatchObject({ allowed: false, reason: "Friday is a day off", overrideKind: "weekday-wall" });
  });

  it("checks against the right week when the block is in another week", () => {
    expect(checkPlacement(DEFAULT_BOUNDARIES, slot("2027-01-07T11:00:00", 60))).toEqual({ allowed: true });
  });

  it("refuses an empty or backwards block", () => {
    const start = local("2026-12-17T14:00:00");
    expect(checkPlacement(DEFAULT_BOUNDARIES, { start, end: start })).toMatchObject({ allowed: false });
  });
});
