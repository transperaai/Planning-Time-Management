import { DateTime } from "luxon";
import type { BoundariesTemplate, IsoWeekday } from "./boundaries";
import type { CapacitySettings } from "./capacity";
import type { TimeRange } from "./week";

/** Plannable minutes on one local date: min(Focus hours, free work time), less the weekly buffer's share. */
export type DayCapacity = { date: string; minutes: number };

/** Work already promised: a Scheduled block (dated by its day) or a Ready Task (dated by its due date). */
export type Commitment = { id: string; title: string; minutes: number; date: string; kind: "scheduled" | "ready" };

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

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

/** One entry per local date from today to `until` (inclusive). Days off and time already gone count as 0. */
export function dailyCapacity(input: {
  boundaries: BoundariesTemplate;
  settings: CapacitySettings;
  busy: TimeRange[];
  now: Date;
  until: string;
}): DayCapacity[] {
  const { boundaries: b, settings, now } = input;
  const keep = 1 - settings.weeklyBufferPercent / 100;
  const last = DateTime.fromISO(input.until, { zone: b.timeZone }).startOf("day");
  const days: DayCapacity[] = [];
  for (let day = DateTime.fromJSDate(now, { zone: b.timeZone }).startOf("day"); day <= last; day = day.plus({ days: 1 })) {
    let minutes = 0;
    if (b.workDays.includes(day.weekday as IsoWeekday)) {
      const at = (m: number) => day.set({ hour: Math.floor(m / 60), minute: m % 60 }).toJSDate();
      const window = { start: new Date(Math.max(at(toMinutes(b.workStart)).getTime(), now.getTime())), end: at(toMinutes(b.workEnd)) };
      if (window.end > window.start) {
        minutes = Math.floor(Math.min(settings.focusMinutesPerDay, freeMinutes(window, input.busy)) * keep);
      }
    }
    days.push({ date: day.toISODate()!, minutes });
  }
  return days;
}

export type GateInput = {
  /** This Task's Estimate, already padded by the Buffer. */
  needMinutes: number;
  dueDate: string;
  dueKind: "hard" | "soft";
  days: DayCapacity[];
  /** Other work already promised (not including this Task). */
  commitments: Commitment[];
};

export type Gate = {
  needMinutes: number;
  /** Plannable time up to the end of the due date, less what's already promised by then. */
  freeMinutes: number;
  fits: boolean;
  shortMinutes: number;
  hard: boolean;
  /** The earliest later due date that would fit. Never offered for hard dates. */
  pushTo: string | null;
  /** Promised work that lands by the due date, biggest first: what dropping could free up. */
  dropCandidates: Commitment[];
};

/** Free time by the end of `date`. */
export function freeBy(date: string, days: DayCapacity[], commitments: Commitment[]): number {
  const supply = days.filter((d) => d.date <= date).reduce((s, d) => s + d.minutes, 0);
  const promised = commitments.filter((c) => c.date <= date).reduce((s, c) => s + c.minutes, 0);
  return supply - promised;
}

/**
 * Free time for something due on `date`: the free time by then, but also by
 * every later deadline, since taking this on must not break a later promise.
 * A later date that's already over-promised is left out: it's a problem
 * either way, and shouldn't block unrelated work. Returns the tightest date too.
 */
export function freeFor(date: string, days: DayCapacity[], commitments: Commitment[]): { free: number; tightest: string } {
  let free = freeBy(date, days, commitments);
  let tightest = date;
  for (const c of commitments) {
    if (c.date <= date) continue;
    const later = freeBy(c.date, days, commitments);
    if (later >= 0 && later < free) {
      free = later;
      tightest = c.date;
    }
  }
  return { free, tightest };
}

/** Does this Task fit before its due date? If not, what are the ways out? */
export function capacityGate(input: GateInput): Gate {
  const { free, tightest } = freeFor(input.dueDate, input.days, input.commitments);
  const fits = input.needMinutes <= free;
  const hard = input.dueKind === "hard";
  let pushTo: string | null = null;
  if (!fits && !hard) {
    pushTo = input.days.find((d) => d.date > input.dueDate && input.needMinutes <= freeFor(d.date, input.days, input.commitments).free)?.date ?? null;
  }
  return {
    needMinutes: input.needMinutes,
    freeMinutes: Math.max(0, free),
    fits,
    shortMinutes: fits ? 0 : input.needMinutes - Math.max(0, free),
    hard,
    pushTo,
    dropCandidates: fits ? [] : input.commitments.filter((c) => c.date <= tightest).sort((a, b) => b.minutes - a.minutes),
  };
}
