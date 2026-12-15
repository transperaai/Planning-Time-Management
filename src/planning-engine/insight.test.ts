import { describe, expect, it } from "vitest";
import { coveredMinutes, insightRange, timeInsight, type InsightTask } from "./insight";
import { DEFAULT_MINIMUMS } from "./minimums";

const zone = "Australia/Melbourne";
const at = (local: string) => new Date(`${local}+11:00`);
const span = (a: string, b: string) => ({ start: at(a), end: at(b) });

const pipeline = { kind: "outcome" as const, outcomeId: "o1", outcome: "Get more project work", project: "Client pipeline" };
const website = { kind: "outcome" as const, outcomeId: "o1", outcome: "Get more project work", project: "Website" };
const tax = { kind: "life-admin" as const, project: "Tax return" };

describe("time and motion", () => {
  it("picks a week or a calendar month", () => {
    expect(insightRange("week", at("2026-12-16T12:00:00"), zone)).toEqual(span("2026-12-14T00:00:00", "2026-12-21T00:00:00"));
    expect(insightRange("month", at("2026-11-16T12:00:00"), zone)).toEqual(span("2026-11-01T00:00:00", "2026-12-01T00:00:00"));
  });

  it("counts overlapping meetings once", () => {
    const within = span("2026-12-14T00:00:00", "2026-12-21T00:00:00");
    expect(coveredMinutes([span("2026-12-15T10:00:00", "2026-12-15T11:00:00"), span("2026-12-15T10:30:00", "2026-12-15T12:00:00"), span("2026-12-16T09:00:00", "2026-12-16T09:30:00")], within)).toBe(150);
    expect(coveredMinutes([span("2026-12-13T23:00:00", "2026-12-14T01:00:00")], within)).toBe(60);
  });

  it("adds up hours by Outcome and Project, Life admin, Play, Faith and other time, with planned vs actual", () => {
    const tasks: InsightTask[] = [
      { home: pipeline, plannedMinutes: 90, actualMinutes: 100 },
      { home: website, plannedMinutes: 180, actualMinutes: null }, // not logged: planned stands in
      { home: tax, plannedMinutes: 45, actualMinutes: 60 },
      { home: { kind: "none" }, plannedMinutes: 0, actualMinutes: 20 },
    ];
    const insight = timeInsight({
      range: span("2026-12-14T00:00:00", "2026-12-21T00:00:00"),
      timeZone: zone,
      tasks,
      kept: [
        { kind: "play", ...span("2026-12-19T14:00:00", "2026-12-19T15:30:00") },
        { kind: "faith", ...span("2026-12-15T07:00:00", "2026-12-15T07:45:00") },
      ],
      events: [span("2026-12-15T10:00:00", "2026-12-15T11:00:00")],
      minimums: DEFAULT_MINIMUMS,
      now: at("2026-12-22T09:00:00"),
    });
    expect(insight.rows.map((r) => [r.label, r.minutes, r.plannedMinutes, r.actualMinutes])).toEqual([
      ["Get more project work", 280, 270, 100],
      ["Life admin", 60, 45, 60],
      ["Tasks without a Project", 20, 0, 20],
      ["Play", 90, 90, 0],
      ["Time with Jesus", 45, 45, 0],
      ["Other calendar time", 60, 0, 0],
    ]);
    expect(insight.rows[0].projects).toEqual([
      { label: "Website", minutes: 180 },
      { label: "Client pipeline", minutes: 100 },
    ]);
    expect(insight.totalMinutes).toBe(555);
    expect(insight.minimumWeeks).toEqual({ play: { met: 0, weeks: 1 }, faith: { met: 0, weeks: 1 } });
  });

  it("counts minimums only for finished weeks that start in the month", () => {
    const play = (d: string) => [
      { kind: "play" as const, ...span(`${d}T10:00:00`, `${d}T11:30:00`) },
      { kind: "play" as const, ...span(`${d}T14:00:00`, `${d}T15:30:00`) },
    ];
    const insight = timeInsight({
      range: span("2026-11-01T00:00:00", "2026-12-01T00:00:00"),
      timeZone: zone,
      tasks: [],
      // Weeks starting 2, 9, 16, 23, 30 Nov. Play met in three of them.
      kept: [...play("2026-11-07"), ...play("2026-11-14"), ...play("2026-11-28")],
      events: [],
      minimums: DEFAULT_MINIMUMS,
      now: at("2026-12-01T09:00:00"), // the week of 30 Nov hasn't finished
    });
    expect(insight.minimumWeeks.play).toEqual({ met: 3, weeks: 4 });
    expect(insight.minimumWeeks.faith).toEqual({ met: 0, weeks: 4 });
  });
});
