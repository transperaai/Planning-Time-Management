import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, gte, lt } from "drizzle-orm";
import {
  DEFAULT_RITUAL_REMINDER,
  furthestRitualStep,
  minimumProgress,
  nextRitualReminder,
  RITUAL_STEPS,
  ritualReminderProblems,
  ritualStepBlocker,
  ritualTime,
  ritualWeekFor,
  type IsoWeekday,
  type MinimumProgress,
  type RitualFacts,
  type RitualReminder,
  type RitualStep,
  type TimeRange,
} from "@/planning-engine";
import { getBoundaries } from "./boundaries";
import { calendarFor, rememberPlannedCalendar } from "./calendar";
import { getDb, schema } from "./db";
import { inboxCount } from "./inbox";
import { getMinimums, listProtectedBlocks } from "./protected";
import type { Workspace } from "./workspace";

const { capacitySettings, ritual, scheduledBlock } = schema;

export const RITUAL_EVENT_TITLE = "Friday Ritual: plan next week";
const RITUAL_EVENT_MINUTES = 60;

export type Ritual = { id: string; week: TimeRange; step: RitualStep; startedAt: Date; completedAt: Date | null };

async function settingsRow(ownerId: string) {
  const db = await getDb();
  const [row] = await db.select().from(capacitySettings).where(eq(capacitySettings.ownerId, ownerId));
  return row ?? null;
}

export async function getRitualReminder(ownerId: string): Promise<RitualReminder> {
  const row = await settingsRow(ownerId);
  return row ? { weekday: row.ritualWeekday as IsoWeekday, time: row.ritualTime } : { ...DEFAULT_RITUAL_REMINDER };
}

/** When the next nudge is booked on the Planned calendar, if it is. */
export async function bookedRitualReminder(ownerId: string): Promise<Date | null> {
  const row = await settingsRow(ownerId);
  return row?.ritualEventStart ?? null;
}

async function saveSettings(ownerId: string, values: Partial<typeof capacitySettings.$inferInsert>) {
  const db = await getDb();
  const set = { ...values, updatedAt: new Date() };
  await db.insert(capacitySettings).values({ ownerId, ...set }).onConflictDoUpdate({ target: capacitySettings.ownerId, set });
}

/**
 * Makes sure the next nudge is on the Planned calendar, so Google reminds you even when the
 * app is closed. Re-books it when the setting changed or the booked one has passed.
 */
export async function bookRitualReminder(workspace: Workspace, now = new Date(), force = false): Promise<Date> {
  const row = await settingsRow(workspace.ownerId);
  const reminder = row ? { weekday: row.ritualWeekday as IsoWeekday, time: row.ritualTime } : DEFAULT_RITUAL_REMINDER;
  const { timeZone } = await getBoundaries(workspace.ownerId);
  const next = nextRitualReminder(now, reminder, timeZone);
  if (!force && row?.ritualEventId && row.ritualEventStart?.getTime() === next.getTime()) return next;

  const gateway = await calendarFor(workspace, next);
  const calendarId = await gateway.ensurePlannedCalendar(timeZone);
  if (!workspace.demo) await rememberPlannedCalendar(workspace.ownerId, calendarId);
  if (row?.ritualEventId && row.ritualEventStart && row.ritualEventStart > now) {
    await gateway.deletePlannedEvent(calendarId, row.ritualEventId).catch((error) => console.error("[ritual] removing old reminder failed", error));
  }
  const eventId = await gateway.createPlannedEvent(calendarId, {
    title: RITUAL_EVENT_TITLE,
    description: "Empty the Inbox, look back at the week, protect Play and time with Jesus, then plan next week.",
    start: next,
    end: new Date(next.getTime() + RITUAL_EVENT_MINUTES * 60_000),
    timeZone,
  });
  await saveSettings(workspace.ownerId, { ritualEventId: eventId, ritualEventStart: next });
  return next;
}

export async function saveRitualReminder(workspace: Workspace, reminder: RitualReminder, now = new Date()): Promise<string[]> {
  const problems = ritualReminderProblems(reminder);
  if (problems.length) return problems;
  await saveSettings(workspace.ownerId, { ritualWeekday: reminder.weekday, ritualTime: reminder.time });
  await bookRitualReminder(workspace, now, true);
  return [];
}

function toRitual(row: typeof ritual.$inferSelect, week: TimeRange): Ritual {
  return { id: row.id, week, step: row.step, startedAt: row.startedAt, completedAt: row.completedAt };
}

/** The Ritual for the week after this one, if you've started it. */
export async function currentRitual(ownerId: string, now = new Date()): Promise<Ritual | null> {
  const { timeZone } = await getBoundaries(ownerId);
  const week = ritualWeekFor(now, timeZone);
  const db = await getDb();
  const [row] = await db.select().from(ritual).where(and(eq(ritual.ownerId, ownerId), eq(ritual.weekStart, week.start)));
  return row ? toRitual(row, week) : null;
}

/** Starts (or resumes) the Ritual for next week. */
export async function startRitual(workspace: Workspace, now = new Date()): Promise<Ritual> {
  const existing = await currentRitual(workspace.ownerId, now);
  if (existing) return existing;
  const { timeZone } = await getBoundaries(workspace.ownerId);
  const week = ritualWeekFor(now, timeZone);
  const db = await getDb();
  await db.insert(ritual).values({ id: randomUUID(), ownerId: workspace.ownerId, weekStart: week.start, startedAt: now, updatedAt: now }).onConflictDoNothing();
  await bookRitualReminder(workspace, now).catch((error) => console.error("[ritual] booking reminder failed", error));
  return (await currentRitual(workspace.ownerId, now))!;
}

export type RitualState = RitualFacts & { minimums: MinimumProgress };

export async function ritualFacts(ownerId: string, week: TimeRange): Promise<RitualState> {
  const [waiting, kept, minimums] = await Promise.all([inboxCount(ownerId), listProtectedBlocks(ownerId, week), getMinimums(ownerId)]);
  const progress = minimumProgress(kept, week, minimums);
  return { inboxCount: waiting, minimumsMet: progress.allMet, minimums: progress };
}

export type RitualMove = { ok: true } | { ok: false; message: string };

/** Go to a step. Back is always fine; forward only past finished steps. */
export async function goToRitualStep(workspace: Workspace, step: RitualStep, now = new Date()): Promise<RitualMove> {
  const current = await currentRitual(workspace.ownerId, now);
  if (!current) return { ok: false, message: "Start the Ritual first." };
  const facts = await ritualFacts(workspace.ownerId, current.week);
  const target = RITUAL_STEPS.indexOf(step);
  if (target > RITUAL_STEPS.indexOf(furthestRitualStep(facts))) {
    const blocked = RITUAL_STEPS.slice(0, target).find((s) => ritualStepBlocker(s, facts));
    return { ok: false, message: ritualStepBlocker(blocked!, facts)! };
  }
  const db = await getDb();
  await db.update(ritual).set({ step, updatedAt: now }).where(eq(ritual.id, current.id));
  return { ok: true };
}

export async function finishRitual(workspace: Workspace, now = new Date()): Promise<RitualMove> {
  const current = await currentRitual(workspace.ownerId, now);
  if (!current) return { ok: false, message: "Start the Ritual first." };
  const facts = await ritualFacts(workspace.ownerId, current.week);
  const blocker = RITUAL_STEPS.map((s) => ritualStepBlocker(s, facts)).find(Boolean);
  if (blocker) return { ok: false, message: blocker };
  const db = await getDb();
  await db.update(ritual).set({ step: "plan", completedAt: now, updatedAt: now }).where(eq(ritual.id, current.id));
  await bookRitualReminder(workspace, now).catch((error) => console.error("[ritual] booking reminder failed", error));
  return { ok: true };
}

export type RitualSummary = { tasks: number; scheduledMinutes: number; firstDays: string[]; minimums: MinimumProgress; nextReminder: Date | null };

/** What next week looks like, for the closing summary. */
export async function ritualSummary(ownerId: string, week: TimeRange): Promise<RitualSummary> {
  const db = await getDb();
  const { timeZone } = await getBoundaries(ownerId);
  const [blocks, facts, nextReminder] = await Promise.all([
    db
      .select({ start: scheduledBlock.start, end: scheduledBlock.end })
      .from(scheduledBlock)
      .where(and(eq(scheduledBlock.ownerId, ownerId), gte(scheduledBlock.start, week.start), lt(scheduledBlock.start, week.end))),
    ritualFacts(ownerId, week),
    bookedRitualReminder(ownerId),
  ]);
  const days = new Set(blocks.map((b) => b.start.toLocaleDateString("en-AU", { weekday: "long", timeZone })));
  const order = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  return {
    tasks: blocks.length,
    scheduledMinutes: blocks.reduce((s, b) => s + (b.end.getTime() - b.start.getTime()) / 60_000, 0),
    firstDays: order.filter((d) => days.has(d)),
    minimums: facts.minimums,
    nextReminder,
  };
}

/** Show the nudge? From the reminder time until the week ends, unless next week is already planned. */
export async function ritualNudge(ownerId: string, now = new Date()): Promise<boolean> {
  const [reminder, { timeZone }] = await Promise.all([getRitualReminder(ownerId), getBoundaries(ownerId)]);
  if (!ritualTime(now, reminder, timeZone)) return false;
  const current = await currentRitual(ownerId, now);
  return !current?.completedAt;
}
