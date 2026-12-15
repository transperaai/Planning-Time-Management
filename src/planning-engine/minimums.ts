import { DateTime } from "luxon";
import type { TimeRange } from "./week";

/** Loose, protected blocks: "Play" and "Time with Jesus". */
export type ProtectedKind = "play" | "faith";
export const PROTECTED_KINDS: ProtectedKind[] = ["play", "faith"];

export const PROTECTED_LABEL: Record<ProtectedKind, string> = { play: "Play", faith: "Time with Jesus" };

/** How long a new block is when dropped on the week. */
export const PROTECTED_BLOCK_MINUTES: Record<ProtectedKind, number> = { play: 90, faith: 45 };

/** The agreed ranges for the weekly minimums. */
export const MINIMUM_RANGES: Record<ProtectedKind, { min: number; max: number }> = {
  play: { min: 180, max: 240 },
  faith: { min: 90, max: 120 },
};

export type Minimums = Record<ProtectedKind, number>;
export const DEFAULT_MINIMUMS: Minimums = { play: 180, faith: 90 };

export function minimumProblems(m: Minimums): string[] {
  const problems: string[] = [];
  for (const kind of PROTECTED_KINDS) {
    const { min, max } = MINIMUM_RANGES[kind];
    if (!(Number.isInteger(m[kind]) && m[kind] >= min && m[kind] <= max)) {
      problems.push(`${PROTECTED_LABEL[kind]} needs to be between ${min / 60}h and ${max / 60}h a week.`);
    }
  }
  return problems;
}

export type ProtectedBlockTimes = { kind: ProtectedKind; start: Date; end: Date };
export type MinimumProgress = Record<ProtectedKind, { minutes: number; target: number; met: boolean }> & { allMet: boolean };

/** How much Play and Faith time is on this week, against the minimums. Only the part inside the week counts. */
export function minimumProgress(blocks: ProtectedBlockTimes[], week: TimeRange, minimums: Minimums): MinimumProgress {
  const inWeek = (b: ProtectedBlockTimes) =>
    Math.max(0, Math.min(b.end.getTime(), week.end.getTime()) - Math.max(b.start.getTime(), week.start.getTime())) / 60_000;
  const of = (kind: ProtectedKind) => {
    const minutes = Math.round(blocks.filter((b) => b.kind === kind).reduce((s, b) => s + inWeek(b), 0));
    return { minutes, target: minimums[kind], met: minutes >= minimums[kind] };
  };
  const play = of("play");
  const faith = of("faith");
  return { play, faith, allMet: play.met && faith.met };
}

/** Moving a block around inside its week is free; moving it to another week needs a reason. */
export function protectedMoveNeedsReason(from: Date, to: Date, timeZone: string): boolean {
  const a = DateTime.fromJSDate(from, { zone: timeZone }).startOf("week");
  const b = DateTime.fromJSDate(to, { zone: timeZone }).startOf("week");
  return a.toMillis() !== b.toMillis();
}
