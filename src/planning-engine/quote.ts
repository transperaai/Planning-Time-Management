import { DateTime } from "luxon";
import { formatEstimate } from "./tasks";
import { freeFor, type Commitment, type DayCapacity } from "./gate";

export type QuoteInput = {
  /** The rough estimate, already padded by the Buffer. */
  needMinutes: number;
  /** Plannable minutes per day (work time only: never weekends or evenings), from today on. */
  days: DayCapacity[];
  commitments: Commitment[];
  /** Work can't start before this date (optional). */
  startDate?: string | null;
};

export type Quote =
  | { found: true; date: string; needMinutes: number; workDays: number; perDayMinutes: number }
  | { found: false; needMinutes: number };

/**
 * The earliest honest finish date: the first day by which this much work fits
 * after everything already promised, without squeezing a later promise.
 */
export function quote(input: QuoteInput): Quote {
  const start = input.startDate ?? input.days[0]?.date ?? "";
  // Days before the start can't be used for this work. Whatever they can't
  // absorb of earlier promises spills onto the start day.
  const before = input.days.filter((d) => d.date < start);
  const supplyBefore = before.reduce((s, d) => s + d.minutes, 0);
  const promisedBefore = input.commitments.filter((c) => c.date < start).reduce((s, c) => s + c.minutes, 0);
  const spill = Math.max(0, promisedBefore - supplyBefore);
  const days = input.days.filter((d) => d.date >= start);
  const commitments: Commitment[] = [
    ...input.commitments.filter((c) => c.date >= start),
    ...(spill ? [{ id: "earlier", title: "Earlier work", minutes: spill, date: start, kind: "ready" as const }] : []),
  ];

  for (const day of days) {
    if (day.minutes === 0) continue; // never finish on a day off
    if (input.needMinutes <= freeFor(day.date, days, commitments).free) {
      const span = days.filter((d) => d.date <= day.date && d.minutes > 0);
      const supply = span.reduce((s, d) => s + d.minutes, 0);
      const promised = commitments.filter((c) => c.date <= day.date).reduce((s, c) => s + c.minutes, 0);
      return {
        found: true,
        date: day.date,
        needMinutes: input.needMinutes,
        workDays: span.length,
        perDayMinutes: Math.round((supply - promised) / span.length),
      };
    }
  }
  return { found: false, needMinutes: input.needMinutes };
}

/** "15h with buffer, about 3h a day free after your current commitments". */
export function quoteBreakdown(q: Extract<Quote, { found: true }>): string {
  const perDay = Math.max(0, Math.round(q.perDayMinutes / 30) * 30);
  const free = perDay === 0 ? "very little time" : `about ${formatEstimate(perDay)} a day`;
  return `${formatEstimate(q.needMinutes)} with buffer, ${free} free after your current commitments`;
}

/** "I can have that to you by Thursday 7 January." */
export function quoteSentence(date: string): string {
  return `I can have that to you by ${DateTime.fromISO(date).toFormat("cccc d LLLL")}.`;
}

/** "Thu 7 Jan" */
export function quoteDateShort(date: string): string {
  return DateTime.fromISO(date).toFormat("ccc d LLL");
}
