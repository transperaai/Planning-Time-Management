import { DateTime } from "luxon";
import type { ProtectedBlockTimes } from "./minimums";
import { minimumProgress, PROTECTED_LABEL, type Minimums, type ProtectedKind } from "./minimums";
import type { TimeRange } from "./week";
import { planningWeekOf } from "./week";

export type InsightPeriod = "week" | "month";

/** The week or calendar month containing `at`, in local time. */
export function insightRange(period: InsightPeriod, at: Date, timeZone: string): TimeRange {
  if (period === "week") return planningWeekOf(at, timeZone);
  const start = DateTime.fromJSDate(at, { zone: timeZone }).startOf("month");
  return { start: start.toJSDate(), end: start.plus({ months: 1 }).toJSDate() };
}

/** Where a Task's time belongs. */
export type TaskHome = { kind: "outcome"; outcomeId: string; outcome: string; project: string } | { kind: "life-admin"; project: string } | { kind: "none" };

export type InsightTask = {
  home: TaskHome;
  /** The booked block, with Buffer. 0 when it was never on the calendar. */
  plannedMinutes: number;
  /** What you logged when you ticked it done, if you did. */
  actualMinutes: number | null;
};

export type InsightInput = {
  range: TimeRange;
  timeZone: string;
  tasks: InsightTask[];
  kept: ProtectedBlockTimes[];
  /** Other calendar events: meetings, appointments. */
  events: TimeRange[];
  minimums: Minimums;
  now: Date;
};

export type InsightRow = {
  key: string;
  label: string;
  kind: "outcome" | "life-admin" | "unfiled" | ProtectedKind | "other";
  /** Where the time went: actual when logged, otherwise the planned block. */
  minutes: number;
  plannedMinutes: number;
  actualMinutes: number;
  projects: { label: string; minutes: number }[];
};

export type MinimumWeeks = Record<ProtectedKind, { met: number; weeks: number }>;

export type Insight = {
  rows: InsightRow[];
  totalMinutes: number;
  /** Weeks inside the period that have finished, and how often each minimum was met. */
  minimumWeeks: MinimumWeeks;
};

const clip = (r: TimeRange, range: TimeRange) =>
  Math.max(0, Math.min(r.end.getTime(), range.end.getTime()) - Math.max(r.start.getTime(), range.start.getTime())) / 60_000;

/** Total time covered by possibly overlapping ranges, counting overlaps once. */
export function coveredMinutes(ranges: TimeRange[], within: TimeRange): number {
  const sorted = ranges
    .map((r) => ({ s: Math.max(r.start.getTime(), within.start.getTime()), e: Math.min(r.end.getTime(), within.end.getTime()) }))
    .filter((r) => r.e > r.s)
    .sort((a, b) => a.s - b.s);
  let total = 0;
  let cs = -Infinity;
  let ce = -Infinity;
  for (const r of sorted) {
    if (r.s > ce) {
      if (ce > cs) total += ce - cs;
      cs = r.s;
      ce = r.e;
    } else ce = Math.max(ce, r.e);
  }
  if (ce > cs) total += ce - cs;
  return Math.round(total / 60_000);
}

/** Hours by Outcome (with Projects), Life admin, Play, Faith and other calendar time. Biggest first within Outcomes. */
export function timeInsight(input: InsightInput): Insight {
  const rows = new Map<string, InsightRow & { byProject: Map<string, number> }>();
  const row = (key: string, label: string, kind: InsightRow["kind"]) => {
    let r = rows.get(key);
    if (!r) rows.set(key, (r = { key, label, kind, minutes: 0, plannedMinutes: 0, actualMinutes: 0, projects: [], byProject: new Map() }));
    return r;
  };

  for (const t of input.tasks) {
    const r =
      t.home.kind === "outcome"
        ? row(`outcome:${t.home.outcomeId}`, t.home.outcome, "outcome")
        : t.home.kind === "life-admin"
          ? row("life-admin", "Life admin", "life-admin")
          : row("unfiled", "Tasks without a Project", "unfiled");
    const spent = t.actualMinutes ?? t.plannedMinutes;
    r.minutes += spent;
    r.plannedMinutes += t.plannedMinutes;
    r.actualMinutes += t.actualMinutes ?? 0;
    if (t.home.kind !== "none") r.byProject.set(t.home.project, (r.byProject.get(t.home.project) ?? 0) + spent);
  }

  const ordered = [...rows.values()].sort((a, b) => {
    const rank = (k: InsightRow["kind"]) => (k === "outcome" ? 0 : k === "life-admin" ? 1 : 2);
    return rank(a.kind) - rank(b.kind) || b.minutes - a.minutes;
  });

  const protectedRows = (["play", "faith"] as const).map((kind) => {
    const minutes = Math.round(input.kept.filter((k) => k.kind === kind).reduce((s, k) => s + clip(k, input.range), 0));
    return { key: kind, label: PROTECTED_LABEL[kind], kind, minutes, plannedMinutes: minutes, actualMinutes: 0, projects: [] };
  });
  const other = coveredMinutes(input.events, input.range);
  const otherRow: InsightRow = { key: "other", label: "Other calendar time", kind: "other", minutes: other, plannedMinutes: 0, actualMinutes: 0, projects: [] };

  const all: InsightRow[] = [
    ...ordered.map(({ byProject, ...r }) => ({
      ...r,
      projects: [...byProject.entries()].map(([label, minutes]) => ({ label, minutes })).sort((a, b) => b.minutes - a.minutes),
    })),
    ...protectedRows,
    otherRow,
  ];

  return { rows: all, totalMinutes: all.reduce((s, r) => s + r.minutes, 0), minimumWeeks: minimumWeeks(input) };
}

function minimumWeeks({ range, timeZone, kept, minimums, now }: InsightInput): MinimumWeeks {
  const out: MinimumWeeks = { play: { met: 0, weeks: 0 }, faith: { met: 0, weeks: 0 } };
  // Weeks that start inside the period and have finished.
  let week = planningWeekOf(range.start, timeZone);
  if (week.start < range.start) week = planningWeekOf(week.end, timeZone);
  for (; week.start < range.end && week.end <= now; week = planningWeekOf(week.end, timeZone)) {
    const p = minimumProgress(kept, week, minimums);
    for (const kind of ["play", "faith"] as const) {
      out[kind].weeks++;
      if (p[kind].met) out[kind].met++;
    }
  }
  return out;
}
