import "server-only";
import { randomUUID } from "node:crypto";
import { DateTime } from "luxon";
import { getDb, schema } from "@/lib/db";
import { addToInbox } from "@/lib/inbox";
import { createOutcome, createProject } from "@/lib/plan";
import { saveTask } from "@/lib/tasks";
import { bufferedMinutes, DEFAULT_CAPACITY, planningWeekOf, PROTECTED_BLOCK_MINUTES, type ProtectedKind } from "@/planning-engine";
import {
  DEMO_HISTORY_WEEKS,
  DEMO_SHORT_PLAY_WEEK,
  DEMO_TIME_ZONE,
  demoHistoryWeek,
  demoInboxTitles,
  demoLifeAdminProjects,
  demoOutcomes,
  demoTasks,
  demoWeekendRescue,
  type DemoHistoryTask,
} from "./seed";

/** Fills a fresh demo workspace with its seeded data. */
export async function seedDemoWorkspace(ownerId: string, now = new Date()): Promise<void> {
  const minutes = 60_000;
  // Distinct, increasing timestamps keep the seeded order stable.
  let tick = now.getTime() - 60 * minutes;
  const next = () => new Date((tick += 1000));

  const projectIds = new Map<string, string>();
  for (const o of demoOutcomes) {
    const outcomeId = await createOutcome(ownerId, { title: o.title, why: o.why }, next());
    for (const title of o.projects) {
      projectIds.set(title, await createProject(ownerId, { title, why: "", home: { kind: "outcome", outcomeId } }, next()));
    }
  }
  for (const title of demoLifeAdminProjects) {
    projectIds.set(title, await createProject(ownerId, { title, why: "", home: { kind: "life-admin" } }, next()));
  }

  for (const t of demoTasks) {
    const { id } = await addToInbox(ownerId, t.title, next());
    await saveTask(
      ownerId,
      id,
      { title: t.title, why: t.why, projectId: projectIds.get(t.project) ?? null, estimateMinutes: t.estimateMinutes, dueDate: null, dueKind: "soft", steps: [] },
      "ready",
    );
  }

  await seedDemoHistory(ownerId, projectIds, now);

  for (const [i, title] of demoInboxTitles.entries()) {
    // Spread over the last few days so "newest first" is visible.
    const createdAt = new Date(now.getTime() - (demoInboxTitles.length - i) * 7 * 60 * minutes);
    await addToInbox(ownerId, title, createdAt);
  }
}

/**
 * The last few weeks, already lived: done Tasks with actual times, Play and Faith kept
 * (one week short on Play), and a weekend Override. Written straight to the database
 * before the pretend calendar exists, so it starts out holding them too.
 */
async function seedDemoHistory(ownerId: string, projectIds: Map<string, string>, now: Date): Promise<void> {
  const db = await getDb();
  const thisMonday = DateTime.fromJSDate(planningWeekOf(now, DEMO_TIME_ZONE).start, { zone: DEMO_TIME_ZONE });
  const tasks: (typeof schema.task.$inferInsert)[] = [];
  const blocks: (typeof schema.scheduledBlock.$inferInsert)[] = [];
  const kept: (typeof schema.protectedBlock.$inferInsert)[] = [];
  const overrides: (typeof schema.override.$inferInsert)[] = [];

  const addTask = (monday: DateTime, t: DemoHistoryTask) => {
    const id = randomUUID();
    const start = monday.plus({ days: t.day }).set({ hour: t.hour }).toJSDate();
    const end = new Date(start.getTime() + bufferedMinutes(t.estimateMinutes, DEFAULT_CAPACITY.bufferPercent) * 60_000);
    const doneAt = new Date(start.getTime() + (t.actualMinutes ?? t.estimateMinutes) * 60_000);
    tasks.push({
      id,
      ownerId,
      title: t.title,
      status: "done",
      projectId: projectIds.get(t.project) ?? null,
      estimateMinutes: t.estimateMinutes,
      actualMinutes: t.actualMinutes,
      doneAt,
      createdAt: monday.minus({ days: 3 }).toJSDate(),
      updatedAt: doneAt,
    });
    blocks.push({ id: randomUUID(), ownerId, taskId: id, start, end, calendarEventId: `seed-${randomUUID()}` });
    return { start, end };
  };
  const keep = (monday: DateTime, kind: ProtectedKind, day: number, hour: number) => {
    const start = monday.plus({ days: day }).set({ hour }).toJSDate();
    kept.push({ id: randomUUID(), ownerId, kind, start, end: new Date(start.getTime() + PROTECTED_BLOCK_MINUTES[kind] * 60_000), calendarEventId: `seed-${randomUUID()}` });
  };

  for (let back = 1; back <= DEMO_HISTORY_WEEKS; back++) {
    const monday = thisMonday.minus({ weeks: back });
    for (const t of demoHistoryWeek) addTask(monday, t);
    keep(monday, "play", 5, 14);
    if (back !== DEMO_SHORT_PLAY_WEEK) keep(monday, "play", 6, 14);
    keep(monday, "faith", 1, 7);
    keep(monday, "faith", 3, 7);
    if (back === 1) {
      const { start, end } = addTask(monday, demoWeekendRescue);
      overrides.push({
        id: randomUUID(),
        ownerId,
        taskId: null,
        taskTitle: demoWeekendRescue.title,
        kind: "weekend",
        wallLabel: "Weekends are for rest",
        reason: "client panic",
        start,
        end,
      });
    }
  }

  await db.insert(schema.task).values(tasks);
  await db.insert(schema.scheduledBlock).values(blocks);
  await db.insert(schema.protectedBlock).values(kept);
  await db.insert(schema.override).values(overrides);
}
