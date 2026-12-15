import { DateTime } from "luxon";

export function greetingFor(now: Date, timeZone = "Australia/Melbourne"): string {
  const hour = DateTime.fromJSDate(now, { zone: timeZone }).hour;
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}
