import { DateTime } from "luxon";
import type { IsoWeekday } from "./boundaries";
import type { TimeRange } from "./week";
import { planningWeekOf } from "./week";

/** The Friday Ritual, in order. */
export const RITUAL_STEPS = ["inbox", "review", "protect", "plan"] as const;
export type RitualStep = (typeof RITUAL_STEPS)[number];

export const RITUAL_STEP_LABEL: Record<RitualStep, string> = {
  inbox: "Empty the Inbox",
  review: "Look back",
  protect: "Protect Play and Faith",
  plan: "Plan next week",
};

/** When the nudge fires each week, local time. */
export type RitualReminder = { weekday: IsoWeekday; time: string };
export const DEFAULT_RITUAL_REMINDER: RitualReminder = { weekday: 5, time: "16:30" };

export function ritualReminderProblems(r: RitualReminder): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(r.weekday) || r.weekday < 1 || r.weekday > 7) problems.push("Pick a day of the week.");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time)) problems.push("Pick a time like 16:30.");
  return problems;
}

function reminderInWeekOf(at: Date, r: RitualReminder, timeZone: string): Date {
  const monday = DateTime.fromJSDate(planningWeekOf(at, timeZone).start, { zone: timeZone });
  const [hour, minute] = r.time.split(":").map(Number);
  return monday.plus({ days: r.weekday - 1 }).set({ hour, minute }).toJSDate();
}

/** The first reminder strictly after `now`. */
export function nextRitualReminder(now: Date, r: RitualReminder, timeZone: string): Date {
  const thisWeek = reminderInWeekOf(now, r, timeZone);
  if (thisWeek > now) return thisWeek;
  const nextWeek = DateTime.fromJSDate(now, { zone: timeZone }).plus({ weeks: 1 }).toJSDate();
  return reminderInWeekOf(nextWeek, r, timeZone);
}

/** A Ritual always plans the week after the one you're in. */
export function ritualWeekFor(now: Date, timeZone: string): TimeRange {
  const next = DateTime.fromJSDate(planningWeekOf(now, timeZone).start, { zone: timeZone }).plus({ weeks: 1 });
  return planningWeekOf(next.toJSDate(), timeZone);
}

/** Has this week's reminder time passed? Then it's Ritual time until the week ends. */
export function ritualTime(now: Date, r: RitualReminder, timeZone: string): boolean {
  return now >= reminderInWeekOf(now, r, timeZone);
}

export type RitualFacts = { inboxCount: number; minimumsMet: boolean };

/** Why you can't move past a step yet, in plain words. Null when you can. */
export function ritualStepBlocker(step: RitualStep, facts: RitualFacts): string | null {
  if (step === "inbox" && facts.inboxCount > 0) {
    return facts.inboxCount === 1 ? "One thing left in the Inbox." : `${facts.inboxCount} things left in the Inbox.`;
  }
  if (step === "protect" && !facts.minimumsMet) return "Place next week's Play and Time with Jesus first.";
  return null;
}

/** The furthest step you may open: you can't skip past a step that isn't done. */
export function furthestRitualStep(facts: RitualFacts): RitualStep {
  for (const step of RITUAL_STEPS) if (ritualStepBlocker(step, facts)) return step;
  return "plan";
}
