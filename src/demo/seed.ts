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
export type DemoTask = { title: string; project: string; estimateMinutes: number; why: string };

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
  {
    title: "Look after my health",
    why: "So I have energy for the people and work I love.",
    projects: ["Run a 10k"],
  },
];

export const demoLifeAdminProjects = ["Do my tax return", "Household admin"];

export const demoTasks: DemoTask[] = [
  { title: "List ten warm leads", project: "Set up a client pipeline", estimateMinutes: 60, why: "Pipeline starts with names." },
  { title: "Fix invoice template", project: "Household admin", estimateMinutes: 30, why: "Get paid without the back-and-forth." },
  { title: "Draft new homepage copy", project: "Refresh my website", estimateMinutes: 120, why: "Say clearly what I do." },
];

/** Brain-dumped items waiting in the demo Inbox, oldest first. */
export const demoInboxTitles = [
  "Build my website",
  "Book car service",
  "Idea: podcast with Tom?",
  "Renew passport",
  "Ask church about the youth camp roster",
  "Look into a standing desk",
  "Email Sarah about the workshop",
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

export type DemoHistoryTask = {
  /** 0 = Monday. */
  day: number;
  hour: number;
  project: string;
  title: string;
  estimateMinutes: number;
  /** Null: ticked done without logging the time. */
  actualMinutes: number | null;
};

/** A typical past week, repeated for the last few weeks so Insight and Review have a month to show. */
export const demoHistoryWeek: DemoHistoryTask[] = [
  { day: 0, hour: 10, project: "Set up a client pipeline", title: "Follow up two warm leads", estimateMinutes: 60, actualMinutes: 95 },
  { day: 1, hour: 11, project: "Refresh my website", title: "Write a case study", estimateMinutes: 120, actualMinutes: 200 },
  { day: 2, hour: 10, project: "Set up a client pipeline", title: "Send a proposal", estimateMinutes: 60, actualMinutes: 110 },
  { day: 2, hour: 13, project: "Do my tax return", title: "Sort tax receipts", estimateMinutes: 60, actualMinutes: 100 },
  { day: 3, hour: 13, project: "Household admin", title: "Pay bills and file paperwork", estimateMinutes: 30, actualMinutes: 50 },
  { day: 3, hour: 15, project: "Household admin", title: "Errands and bookings", estimateMinutes: 60, actualMinutes: 130 },
  { day: 4, hour: 7, project: "Run a 10k", title: "Long run", estimateMinutes: 60, actualMinutes: 80 },
  { day: 4, hour: 11, project: "Morning reading plan", title: "Reading plan: catch up", estimateMinutes: 30, actualMinutes: null },
];

/** How many past weeks get history. */
export const DEMO_HISTORY_WEEKS = 5;
/** Which past week (1 = last week) had only one Play block. */
export const DEMO_SHORT_PLAY_WEEK = 3;
/** Last week also had a Saturday rescue job, placed with an Override. */
export const demoWeekendRescue: DemoHistoryTask = {
  day: 5,
  hour: 10,
  project: "Set up a client pipeline",
  title: "Fix a client's broken contact form",
  estimateMinutes: 60,
  actualMinutes: 90,
};
