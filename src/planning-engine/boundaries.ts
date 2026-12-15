import { DateTime } from "luxon";
import { planningWeekOf } from "./week";

/** Local clock time, "HH:MM" (24-hour). */
export type ClockTime = string;
/** ISO weekday: 1 = Monday … 7 = Sunday. */
export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type BoundariesTemplate = {
  timeZone: string;
  wake: ClockTime;
  workStart: ClockTime;
  workEnd: ClockTime;
  screensOff: ClockTime;
  sleep: ClockTime;
  workDays: IsoWeekday[];
};

export const DEFAULT_BOUNDARIES: BoundariesTemplate = {
  timeZone: "Australia/Melbourne",
  wake: "08:00",
  workStart: "09:30",
  workEnd: "17:30",
  screensOff: "17:30",
  sleep: "22:45",
  workDays: [1, 2, 3, 4, 5],
};

export type WallKind = "sleep" | "before-work" | "after-work" | "screens-off" | "day-off";

/** A time range work can't be placed in, with the plain-words reason. */
export type Wall = { start: Date; end: Date; kind: WallKind; label: string };

const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;

function minutes(time: ClockTime): number | null {
  const m = CLOCK.exec(time);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** "17:30" → "5:30pm", "08:00" → "8am" */
export function friendlyTime(time: ClockTime): string {
  const total = minutes(time) ?? 0;
  const h = Math.floor(total / 60);
  const m = total % 60;
  const suffix = h < 12 ? "am" : "pm";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12}${suffix}` : `${h12}:${String(m).padStart(2, "0")}${suffix}`;
}

const FIELD_NAMES: Record<"wake" | "workStart" | "workEnd" | "screensOff" | "sleep", string> = {
  wake: "Wake time",
  workStart: "Work start",
  workEnd: "Work end",
  screensOff: "Screens off",
  sleep: "Bedtime",
};

/** Plain-words problems with a template; empty when it's a valid shape. */
export function boundaryProblems(t: BoundariesTemplate): string[] {
  const problems: string[] = [];
  const keys = Object.keys(FIELD_NAMES) as (keyof typeof FIELD_NAMES)[];
  for (const key of keys) {
    if (minutes(t[key]) === null) problems.push(`${FIELD_NAMES[key]} doesn't look like a time.`);
  }
  if (problems.length) return problems;

  const [wake, workStart, workEnd, screensOff, sleep] = keys.map((k) => minutes(t[k])!);
  if (workStart < wake) problems.push("Work can't start before you wake up.");
  if (workEnd <= workStart) problems.push("Work has to end after it starts.");
  if (workEnd >= sleep) problems.push("Work has to end before bedtime.");
  if (workEnd > screensOff) problems.push("Work has to end before screens off.");
  if (screensOff >= sleep) problems.push("Screens off has to come before bedtime.");
  if (sleep <= wake) problems.push("Bedtime has to be after you wake up (before midnight, for now).");
  if (t.workDays.length === 0) problems.push("Pick at least one work day.");
  return problems;
}

/**
 * Every Wall in the planning week containing `at`. Together with work hours on
 * work days, the Walls cover the whole week with no gaps or overlaps.
 * Assumes a valid template (see boundaryProblems).
 */
export function wallsForWeek(t: BoundariesTemplate, at: Date): Wall[] {
  const monday = DateTime.fromJSDate(planningWeekOf(at, t.timeZone).start, { zone: t.timeZone });
  const walls: Wall[] = [];

  for (let i = 0; i < 7; i++) {
    const day = monday.plus({ days: i });
    const at = (time: ClockTime) => {
      const total = minutes(time)!;
      return day.set({ hour: Math.floor(total / 60), minute: total % 60, second: 0, millisecond: 0 }).toJSDate();
    };
    const wall = (start: Date, end: Date, kind: WallKind, label: string) => {
      if (end > start) walls.push({ start, end, kind, label });
    };
    const midnight = day.startOf("day").toJSDate();
    const nextMidnight = day.plus({ days: 1 }).startOf("day").toJSDate();

    wall(midnight, at(t.wake), "sleep", `Sleep until ${friendlyTime(t.wake)}`);
    if (t.workDays.includes(day.weekday as IsoWeekday)) {
      wall(at(t.wake), at(t.workStart), "before-work", `Work starts at ${friendlyTime(t.workStart)}`);
      wall(at(t.workEnd), at(t.screensOff), "after-work", `Work ends at ${friendlyTime(t.workEnd)}`);
      wall(at(t.screensOff), at(t.sleep), "screens-off", `Screens off after ${friendlyTime(t.screensOff)}`);
    } else {
      const weekend = day.weekday >= 6 && !t.workDays.some((d) => d >= 6);
      wall(at(t.wake), at(t.sleep), "day-off", weekend ? "Weekends are for rest" : `${day.toFormat("cccc")} is a day off`);
    }
    wall(at(t.sleep), nextMidnight, "sleep", `Bedtime from ${friendlyTime(t.sleep)}`);
  }
  return walls;
}
