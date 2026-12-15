import { DateTime } from "luxon";
import type { BusyBlock } from "@/calendar-gateway";
import { planningWeekOf } from "@/planning-engine";

/**
 * Seeded fake data for demo mode. Everything is built relative to "now" so the
 * demo always shows the current week. Later tickets store Outcomes and Tasks
 * in the database under the demo workspace; ticket 01 only shows them.
 */
export const DEMO_TIME_ZONE = "Australia/Melbourne";

export type DemoOutcome = { title: string; why: string; projects: string[] };
export type DemoTask = { title: string; project: string; estimateMinutes: number | null; status: "Ready" };

export const demoOutcomes: DemoOutcome[] = [
  {
    title: "Get more project work",
    why: "Freedom to choose work I love and pay the bills without stress.",
    projects: ["Set up a client pipeline", "Refresh my website"],
  },
  {
    title: "Grow closer to Jesus",
    why: "Everything else flows from this.",
    projects: ["Morning reading plan"],
  },
];

export const demoLifeAdminProjects = ["Do my tax return", "Household admin"];

export const demoTasks: DemoTask[] = [
  { title: "Email Sarah about the workshop", project: "Set up a client pipeline", estimateMinutes: 45, status: "Ready" },
  { title: "List ten warm leads", project: "Set up a client pipeline", estimateMinutes: 60, status: "Ready" },
  { title: "Fix invoice template", project: "Life admin", estimateMinutes: 30, status: "Ready" },
  { title: "Draft new homepage copy", project: "Refresh my website", estimateMinutes: 120, status: "Ready" },
];

/** Brain-dumped items waiting in the demo Inbox, oldest first. */
export const demoInboxTitles = [
  "Book car service",
  "Idea: podcast with Tom?",
  "Renew passport",
  "Ask church about the youth camp roster",
  "Look into a standing desk",
];

/** A believable fake week of existing calendar events for the week containing `now`. */
export function demoCalendarEvents(now: Date, timeZone = DEMO_TIME_ZONE): BusyBlock[] {
  const monday = DateTime.fromJSDate(planningWeekOf(now, timeZone).start, { zone: timeZone });
  const at = (dayOffset: number, hour: number, minute = 0) =>
    monday.plus({ days: dayOffset }).set({ hour, minute }).toJSDate();
  const event = (id: string, calendarName: string, title: string, start: Date, end: Date): BusyBlock => ({
    id,
    calendarName,
    title,
    start,
    end,
  });

  return [
    event("demo-1", "Work", "Client check-in", at(1, 10), at(1, 11)),
    event("demo-2", "Work", "Team planning", at(1, 14), at(1, 15, 30)),
    event("demo-3", "Personal", "Dentist", at(3, 11), at(3, 12)),
    event("demo-4", "Work", "Workshop prep call", at(4, 9, 30), at(4, 10, 15)),
    event("demo-5", "Personal", "Lunch with Mum", at(5, 12), at(5, 14)),
  ];
}
