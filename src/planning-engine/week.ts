import { DateTime } from "luxon";

export type TimeRange = { start: Date; end: Date };

/** The planning week containing `at`: Monday 00:00 to the next Monday 00:00, local time. */
export function planningWeekOf(at: Date, timeZone: string): TimeRange {
  const local = DateTime.fromJSDate(at, { zone: timeZone });
  const start = local.startOf("week"); // Luxon weeks start on Monday (ISO)
  const end = start.plus({ weeks: 1 });
  return { start: start.toJSDate(), end: end.toJSDate() };
}
