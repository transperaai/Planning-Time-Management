import { DateTime } from "luxon";
import type { BoundariesTemplate, IsoWeekday } from "./boundaries";
import { formatEstimate } from "./tasks";
import { planningWeekOf, type TimeRange } from "./week";

/** How honest the plan is about time. Whole numbers so they store and compare exactly. */
export type CapacitySettings = {
  /** Every Estimate is multiplied by this when scheduled and counted: 150 means 1.5×. */
  bufferPercent: number;
  /** At most this much of a work day counts as plannable, after meetings. */
  focusMinutesPerDay: number;
  /** Share of the week's plannable time held back for overruns. */
  weeklyBufferPercent: number;
};

export const DEFAULT_CAPACITY: CapacitySettings = { bufferPercent: 150, focusMinutesPerDay: 300, weeklyBufferPercent: 10 };

export const BUFFER_LIMITS = { min: 100, max: 300 } as const;
export const FOCUS_LIMITS = { min: 30, max: 720 } as const;
export const WEEKLY_BUFFER_LIMITS = { min: 0, max: 50 } as const;

export function capacityProblems(s: CapacitySettings): string[] {
  const problems: string[] = [];
  const ok = (n: number, lo: number, hi: number) => Number.isInteger(n) && n >= lo && n <= hi;
  if (!ok(s.bufferPercent, BUFFER_LIMITS.min, BUFFER_LIMITS.max)) problems.push("Buffer needs to be between 1.0× and 3.0×.");
  if (!ok(s.focusMinutesPerDay, FOCUS_LIMITS.min, FOCUS_LIMITS.max)) problems.push("Focus hours need to be between 30 minutes and 12 hours a day.");
  if (!ok(s.weeklyBufferPercent, WEEKLY_BUFFER_LIMITS.min, WEEKLY_BUFFER_LIMITS.max)) problems.push("Weekly buffer needs to be between 0% and 50%.");
  return problems;
}

/** The time a Task really takes: its Estimate padded by the Buffer, rounded up to 5 minutes. */
export function bufferedMinutes(estimateMinutes: number, bufferPercent: number): number {
  return Math.ceil((estimateMinutes * bufferPercent) / 100 / 5) * 5;
}

/** "1h (1h 30m with buffer)", or just "1h" when there's no Buffer. */
export function formatBufferedEstimate(estimateMinutes: number, bufferPercent: number): string {
  const padded = bufferedMinutes(estimateMinutes, bufferPercent);
  if (padded === estimateMinutes) return formatEstimate(estimateMinutes);
  return `${formatEstimate(estimateMinutes)} (${formatEstimate(padded)} with buffer)`;
}

/** Like formatEstimate, but says "0h" for nothing. */
export function formatHours(minutes: number): string {
  return minutes === 0 ? "0h" : formatEstimate(Math.abs(minutes));
}

export type WeekCapacityInput = {
  boundaries: BoundariesTemplate;
  settings: CapacitySettings;
  /** Any moment in the week to count. */
  weekOf: Date;
  /** Events on the person's other calendars. */
  busy: TimeRange[];
  /** The app's own Scheduled blocks, already padded by the Buffer. */
  scheduled: TimeRange[];
  /** Time already gone doesn't count. */
  now: Date;
};

export type WeekCapacity = {
  /** Sum over work days of min(Focus hours, free work time after events). */
  focusMinutes: number;
  weeklyBufferMinutes: number;
  scheduledMinutes: number;
  /** focus − scheduled − weekly buffer. Negative means over-booked. */
  leftMinutes: number;
};

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const overlap = (a: TimeRange, b: TimeRange) =>
  Math.max(0, Math.min(a.end.getTime(), b.end.getTime()) - Math.max(a.start.getTime(), b.start.getTime())) / 60_000;

/** Minutes of `window` not covered by any of `ranges` (which may overlap each other). */
function freeMinutes(window: TimeRange, ranges: TimeRange[]): number {
  const clipped = ranges
    .map((r) => ({ start: Math.max(r.start.getTime(), window.start.getTime()), end: Math.min(r.end.getTime(), window.end.getTime()) }))
    .filter((r) => r.end > r.start)
    .sort((a, b) => a.start - b.start);
  let covered = 0;
  let reach = window.start.getTime();
  for (const r of clipped) {
    const from = Math.max(r.start, reach);
    if (r.end > from) {
      covered += r.end - from;
      reach = r.end;
    }
  }
  return (window.end.getTime() - window.start.getTime() - covered) / 60_000;
}

/**
 * How much plannable time is left in a week. Only the rest of the week counts:
 * days already gone add nothing, and today counts its free work time from now
 * (still capped at the Focus hours).
 */
export function weekCapacity(input: WeekCapacityInput): WeekCapacity {
  const { boundaries: b, settings, now } = input;
  const week = planningWeekOf(input.weekOf, b.timeZone);
  const monday = DateTime.fromJSDate(week.start, { zone: b.timeZone });
  const startMin = toMinutes(b.workStart);
  const endMin = toMinutes(b.workEnd);

  let focusMinutes = 0;
  for (let i = 0; i < 7; i++) {
    const day = monday.plus({ days: i });
    if (!b.workDays.includes(day.weekday as IsoWeekday)) continue;
    const at = (m: number) => day.set({ hour: Math.floor(m / 60), minute: m % 60, second: 0, millisecond: 0 }).toJSDate();
    const window = { start: new Date(Math.max(at(startMin).getTime(), now.getTime())), end: at(endMin) };
    if (window.end <= window.start) continue;
    focusMinutes += Math.min(settings.focusMinutesPerDay, Math.floor(freeMinutes(window, input.busy)));
  }

  const weeklyBufferMinutes = Math.round((focusMinutes * settings.weeklyBufferPercent) / 100 / 15) * 15;
  const remaining = { start: new Date(Math.max(week.start.getTime(), now.getTime())), end: week.end };
  const scheduledMinutes = Math.round(input.scheduled.reduce((sum, s) => sum + overlap(s, remaining), 0));
  return {
    focusMinutes,
    weeklyBufferMinutes,
    scheduledMinutes,
    leftMinutes: focusMinutes - scheduledMinutes - weeklyBufferMinutes,
  };
}
