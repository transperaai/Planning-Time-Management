import { describe, expect, it } from "vitest";
import { DEFAULT_OUTCOME_CAP, outcomeCapProblems, outcomeCapReached } from "./outcomes";

describe("active Outcome cap", () => {
  it("is 3 by default, and a 4th needs one to step aside", () => {
    expect(DEFAULT_OUTCOME_CAP).toBe(3);
    expect(outcomeCapReached(2, 3)).toBe(false);
    expect(outcomeCapReached(3, 3)).toBe(true);
    expect(outcomeCapReached(4, 3)).toBe(true); // e.g. after lowering the cap
  });

  it("can be changed within sensible limits", () => {
    expect(outcomeCapProblems(1)).toEqual([]);
    expect(outcomeCapProblems(5)).toEqual([]);
    expect(outcomeCapProblems(0)).toHaveLength(1);
    expect(outcomeCapProblems(11)).toHaveLength(1);
    expect(outcomeCapProblems(2.5)).toHaveLength(1);
  });
});
