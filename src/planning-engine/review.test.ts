import { describe, expect, it } from "vitest";
import { estimateSummary, formatDifference, isResourcingSignal, ratioSentence } from "./review";

const t = (id: string, estimateMinutes: number | null, actualMinutes: number | null) => ({ id, title: id, estimateMinutes, actualMinutes });

describe("estimates vs actuals", () => {
  it("lists each difference and a total ratio", () => {
    const s = estimateSummary([t("email", 45, 100), t("invoice", 30, 30), t("copy", 120, 160)]);
    expect(s.rows.map((r) => r.differenceMinutes)).toEqual([55, 0, 40]);
    expect(s).toMatchObject({ estimateMinutes: 195, actualMinutes: 290, ratio: 1.5 });
    expect(ratioSentence(s.ratio)).toBe("You took 1.5× your estimates.");
  });

  it("leaves out Tasks without an actual from the total", () => {
    const s = estimateSummary([t("a", 60, 96), t("b", 60, null)]);
    expect(s.rows[1].differenceMinutes).toBeNull();
    expect(s.ratio).toBe(1.6);
  });

  it("is kind either way", () => {
    expect(ratioSentence(0.8)).toBe("You took 0.8× your estimates: quicker than you thought.");
    expect(ratioSentence(1)).toBe("You took 1.0× your estimates: spot on.");
    expect(ratioSentence(estimateSummary([]).ratio)).toMatch(/nothing to compare/);
  });

  it("formats differences", () => {
    expect(formatDifference(40)).toBe("+40m");
    expect(formatDifference(-15)).toBe("−15m");
    expect(formatDifference(0)).toBe("on the dot");
    expect(formatDifference(100)).toBe("+1h 40m");
  });
});

describe("Resourcing signals", () => {
  it("are weekend Overrides", () => {
    expect(isResourcingSignal({ kind: "weekend" })).toBe(true);
    expect(isResourcingSignal({ kind: "weekday-wall" })).toBe(false);
    expect(isResourcingSignal({ kind: "play-faith" })).toBe(false);
  });
});
