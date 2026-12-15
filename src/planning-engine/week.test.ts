import { describe, expect, it } from "vitest";
import { planningWeekOf } from "./index";

const MELBOURNE = "Australia/Melbourne";

describe("planningWeekOf", () => {
  it("starts the week at Monday midnight local time", () => {
    // Thursday 17 Dec 2026, 3pm in Melbourne (AEDT, UTC+11)
    const week = planningWeekOf(new Date("2026-12-17T04:00:00Z"), MELBOURNE);
    // Monday 14 Dec 00:00 AEDT
    expect(week.start.toISOString()).toBe("2026-12-13T13:00:00.000Z");
    expect(week.end.toISOString()).toBe("2026-12-20T13:00:00.000Z");
  });

  it("treats Monday 00:30 local as the same week even though it is Sunday in UTC", () => {
    const week = planningWeekOf(new Date("2026-12-20T13:30:00Z"), MELBOURNE);
    expect(week.start.toISOString()).toBe("2026-12-20T13:00:00.000Z");
  });

  it("is 169 hours long across the April daylight-saving end", () => {
    // Clocks go back on Sunday 5 April 2026 in Melbourne
    const week = planningWeekOf(new Date("2026-04-01T00:00:00Z"), MELBOURNE);
    expect(week.start.toISOString()).toBe("2026-03-29T13:00:00.000Z");
    expect(week.end.toISOString()).toBe("2026-04-05T14:00:00.000Z");
  });

  it("is 167 hours long across the October daylight-saving start", () => {
    // Clocks go forward on Sunday 4 October 2026 in Melbourne
    const week = planningWeekOf(new Date("2026-10-01T00:00:00Z"), MELBOURNE);
    expect(week.start.toISOString()).toBe("2026-09-27T14:00:00.000Z");
    expect(week.end.toISOString()).toBe("2026-10-04T13:00:00.000Z");
  });
});
