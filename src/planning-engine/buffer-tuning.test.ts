import { describe, expect, it } from "vitest";
import { bufferSuggestion, bufferSuggestionSentence, notEnoughSentence, trimmedRatio, type EstimateSample } from "./buffer-tuning";

const s = (estimateMinutes: number, actualMinutes: number): EstimateSample => ({ estimateMinutes, actualMinutes });
const many = (n: number, sample: EstimateSample) => Array.from({ length: n }, () => sample);

describe("Buffer suggestion", () => {
  it("needs 10 done Tasks with actuals, and says how many more", () => {
    const nine = many(9, s(60, 100));
    const result = bufferSuggestion([...nine, s(60, 0), s(0, 30)], 150, null);
    expect(result).toEqual({ kind: "not-enough", have: 9, needed: 1 });
    if (result.kind !== "not-enough") throw new Error();
    expect(notEnoughSentence(result)).toBe("Log the actual time on 1 more done Task and you'll get a Buffer suggestion based on how long things really take.");
  });

  it("trims outliers before averaging", () => {
    // 8 Tasks at 1.7×, one 6× disaster, one 0.5× fluke.
    const samples = [...many(8, s(60, 102)), s(60, 360), s(60, 30)];
    expect(trimmedRatio(samples)).toBeCloseTo(1.7, 5);
    expect(trimmedRatio([])).toBeNull();
  });

  it("suggests the rounded ratio, in plain words", () => {
    const result = bufferSuggestion([...many(8, s(60, 102)), s(60, 360), s(60, 30)], 150, null);
    expect(result).toEqual({ kind: "suggest", ratio: 1.7, suggestedPercent: 170, currentPercent: 150 });
    if (result.kind !== "suggest") throw new Error();
    expect(bufferSuggestionSentence(result)).toBe("Your Tasks take 1.7× your estimates. Change Buffer from 1.5× to 1.7×?");
  });

  it("says nothing when the Buffer already fits, and stays within 1.0×–3.0×", () => {
    expect(bufferSuggestion(many(10, s(60, 90)), 150, null)).toEqual({ kind: "matches", ratio: 1.5 });
    expect(bufferSuggestion(many(10, s(60, 30)), 150, null)).toMatchObject({ suggestedPercent: 100 });
    expect(bufferSuggestion(many(10, s(60, 300)), 150, null)).toMatchObject({ suggestedPercent: 300 });
  });

  it("an ignored suggestion stays hidden until the ratio moves by 0.2× or more", () => {
    expect(bufferSuggestion(many(10, s(60, 102)), 150, 170)).toEqual({ kind: "ignored", ratio: 1.7, suggestedPercent: 170 });
    expect(bufferSuggestion(many(10, s(60, 108)), 150, 170)).toMatchObject({ kind: "ignored", suggestedPercent: 180 });
    expect(bufferSuggestion(many(10, s(60, 114)), 150, 170)).toMatchObject({ kind: "suggest", suggestedPercent: 190 });
  });
});
