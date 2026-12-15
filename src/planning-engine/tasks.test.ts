import { describe, expect, it } from "vitest";
import { formatEstimate, formatEstimateVsActual, parseEstimate, readyProblems, suggestSplit } from "./index";

describe("parseEstimate", () => {
  it.each([
    ["45", 45],
    ["45m", 45],
    ["45 min", 45],
    ["1h", 60],
    ["1.5h", 90],
    ["1h30", 90],
    ["1h 30m", 90],
    ["2 hours", 120],
    ["12h", 720],
    ["1:15", 75],
  ])("reads %s as %i minutes", (input, minutes) => {
    expect(parseEstimate(input)).toBe(minutes);
  });

  it.each(["", "soon", "0", "-5", "1h70"])("rejects %s", (input) => {
    expect(parseEstimate(input)).toBeNull();
  });
});

describe("formatEstimate", () => {
  it.each([
    [45, "45m"],
    [60, "1h"],
    [90, "1h 30m"],
    [720, "12h"],
  ])("shows %i minutes as %s", (minutes, text) => {
    expect(formatEstimate(minutes)).toBe(text);
  });
});

describe("readyProblems", () => {
  it("is ready with a Project and an Estimate of 3 hours or less", () => {
    expect(readyProblems({ projectId: "p1", estimateMinutes: 180 })).toEqual([]);
  });

  it("needs a Project and an Estimate", () => {
    expect(readyProblems({ projectId: null, estimateMinutes: null }).map((p) => p.message)).toEqual([
      "Pick a Project",
      "Add an Estimate",
    ]);
  });

  it("asks for a split over 3 hours", () => {
    expect(readyProblems({ projectId: "p1", estimateMinutes: 181 })).toEqual([
      { code: "too-big", message: "Split this into Tasks of 3 hours or less" },
    ]);
  });
});

describe("suggestSplit", () => {
  it("breaks 12 hours into four 3-hour chunks", () => {
    expect(suggestSplit("Build my website", 720)).toEqual([
      { title: "Build my website (part 1)", estimateMinutes: 180 },
      { title: "Build my website (part 2)", estimateMinutes: 180 },
      { title: "Build my website (part 3)", estimateMinutes: 180 },
      { title: "Build my website (part 4)", estimateMinutes: 180 },
    ]);
  });

  it("shares an awkward total out in quarter hours, never over 3 hours", () => {
    const parts = suggestSplit("Taxes", 200);
    expect(parts.map((p) => p.estimateMinutes)).toEqual([105, 95]);
    expect(parts.reduce((s, p) => s + p.estimateMinutes, 0)).toBe(200);
  });

  it("keeps every chunk at or under 3 hours", () => {
    for (const total of [181, 359, 361, 541, 1000]) {
      const parts = suggestSplit("x", total);
      expect(parts.every((p) => p.estimateMinutes <= 180 && p.estimateMinutes > 0)).toBe(true);
      expect(parts.reduce((s, p) => s + p.estimateMinutes, 0)).toBe(total);
    }
  });
});

describe("formatEstimateVsActual", () => {
  it("shows estimate against actual, no judgement", () => {
    expect(formatEstimateVsActual(60, 100)).toBe("Est 1h · Actual 1h 40m");
    expect(formatEstimateVsActual(45, null)).toBe("Est 45m");
    expect(formatEstimateVsActual(null, 30)).toBe("Actual 30m");
  });
});
