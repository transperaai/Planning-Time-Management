/**
 * Planning engine: the pure, framework-free core of the app.
 *
 * Every rule about time lives here (Walls, Focus hours, Buffer, Capacity gate,
 * Quotes, weekly minimums). It does no I/O: callers pass in everything it
 * needs, including the user's time zone, and get plain answers back.
 *
 * Ticket 01 only adds the planning week. Later tickets grow this module.
 */
import { DateTime } from "luxon";

export type TimeRange = { start: Date; end: Date };

/** The planning week containing `at`: Monday 00:00 to the next Monday 00:00, local time. */
export function planningWeekOf(at: Date, timeZone: string): TimeRange {
  const local = DateTime.fromJSDate(at, { zone: timeZone });
  const start = local.startOf("week"); // Luxon weeks start on Monday (ISO)
  const end = start.plus({ weeks: 1 });
  return { start: start.toJSDate(), end: end.toJSDate() };
}
