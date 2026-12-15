import { describe, expect, it } from "vitest";
import { DEFAULT_MINIMUMS, minimumProblems, minimumProgress, protectedMoveNeedsReason } from "./minimums";
import { checkPlacement } from "./placement";
import { DEFAULT_BOUNDARIES } from "./boundaries";
import { planningWeekOf } from "./week";

const at = (local: string) => new Date(`${local}+11:00`);
const week = planningWeekOf(at("2026-12-16T12:00:00"), "Australia/Melbourne");
const play = (from: string, to: string) => ({ kind: "play" as const, start: at(from), end: at(to) });
const faith = (from: string, to: string) => ({ kind: "faith" as const, start: at(from), end: at(to) });

describe("weekly minimums", () => {
  it("not met: shows how far along each one is", () => {
    const p = minimumProgress([play("2026-12-19T14:00:00", "2026-12-19T15:30:00"), faith("2026-12-15T07:00:00", "2026-12-15T07:45:00")], week, DEFAULT_MINIMUMS);
    expect(p).toEqual({ play: { minutes: 90, target: 180, met: false }, faith: { minutes: 45, target: 90, met: false }, allMet: false });
  });

  it("met: Play Saturday afternoon and Wednesday evening, Faith Tuesday and Sunday mornings", () => {
    const p = minimumProgress(
      [
        play("2026-12-19T14:00:00", "2026-12-19T15:30:00"),
        play("2026-12-16T18:30:00", "2026-12-16T20:00:00"),
        faith("2026-12-15T07:00:00", "2026-12-15T07:45:00"),
        faith("2026-12-20T08:00:00", "2026-12-20T08:45:00"),
      ],
      week,
      DEFAULT_MINIMUMS,
    );
    expect(p).toMatchObject({ play: { minutes: 180, met: true }, faith: { minutes: 90, met: true }, allMet: true });
  });

  it("only counts time inside the week", () => {
    const p = minimumProgress(
      [play("2026-12-20T23:00:00", "2026-12-21T01:00:00"), play("2026-12-22T14:00:00", "2026-12-22T18:00:00")],
      week,
      DEFAULT_MINIMUMS,
    );
    expect(p.play.minutes).toBe(60);
  });

  it("a higher minimum isn't met by the default amount", () => {
    const blocks = [play("2026-12-19T14:00:00", "2026-12-19T17:00:00")];
    expect(minimumProgress(blocks, week, DEFAULT_MINIMUMS).play.met).toBe(true);
    expect(minimumProgress(blocks, week, { play: 240, faith: 120 }).play.met).toBe(false);
  });

  it("minimums stay within the agreed ranges", () => {
    expect(minimumProblems(DEFAULT_MINIMUMS)).toEqual([]);
    expect(minimumProblems({ play: 240, faith: 120 })).toEqual([]);
    expect(minimumProblems({ play: 120, faith: 90 })).toEqual(["Play needs to be between 3h and 4h a week."]);
    expect(minimumProblems({ play: 180, faith: 150 })).toEqual(["Time with Jesus needs to be between 1.5h and 2h a week."]);
  });

  it("moving within the week is free; to another week needs a reason", () => {
    const zone = "Australia/Melbourne";
    expect(protectedMoveNeedsReason(at("2026-12-16T19:00:00"), at("2026-12-20T19:00:00"), zone)).toBe(false);
    expect(protectedMoveNeedsReason(at("2026-12-16T19:00:00"), at("2026-12-21T19:00:00"), zone)).toBe(true);
  });
});

describe("Play and Faith blocks are Walls for work", () => {
  it("refuses a Task on top of one, with an Override kind of play-faith", () => {
    const blocks = [play("2026-12-16T15:00:00", "2026-12-16T16:30:00")];
    expect(checkPlacement(DEFAULT_BOUNDARIES, { start: at("2026-12-16T14:30:00"), end: at("2026-12-16T15:30:00") }, blocks)).toEqual({
      allowed: false,
      reason: "Play time is protected",
      wall: null,
      overrideKind: "play-faith",
    });
    expect(checkPlacement(DEFAULT_BOUNDARIES, { start: at("2026-12-16T13:00:00"), end: at("2026-12-16T15:00:00") }, blocks)).toEqual({ allowed: true });
  });
});

describe("Faith blocks", () => {
  it("say so in plain words", () => {
    const blocks = [faith("2026-12-16T10:00:00", "2026-12-16T10:45:00")];
    expect(checkPlacement(DEFAULT_BOUNDARIES, { start: at("2026-12-16T10:30:00"), end: at("2026-12-16T11:00:00") }, blocks)).toMatchObject({
      allowed: false,
      reason: "Time with Jesus is protected",
    });
  });
});
