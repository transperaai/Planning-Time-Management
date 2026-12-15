import "server-only";
import { and, eq, gte, isNull, lt } from "drizzle-orm";
import { timeInsight, insightRange, planningWeekOf, type Insight, type InsightPeriod, type InsightTask, type TaskHome, type TimeRange } from "@/planning-engine";
import { getBoundaries } from "./boundaries";
import { listBusyBetween } from "./calendar";
import { getDb, schema } from "./db";
import { getMinimums, listProtectedBlocks } from "./protected";
import type { Workspace } from "./workspace";

const { outcome, project, scheduledBlock, task } = schema;

export type InsightReport = Insight & { period: InsightPeriod; range: TimeRange; timeZone: string; calendarProblem: boolean };

function homeOf(row: { project: string | null; lifeAdmin: boolean | null; outcomeId: string | null; outcome: string | null }): TaskHome {
  if (row.project && row.outcomeId && row.outcome) return { kind: "outcome", outcomeId: row.outcomeId, outcome: row.outcome, project: row.project };
  if (row.project && row.lifeAdmin) return { kind: "life-admin", project: row.project };
  return { kind: "none" };
}

/** Where the time went in a week or month. Reads only. */
export async function getInsight(workspace: Workspace, period: InsightPeriod, at: Date, now = new Date()): Promise<InsightReport> {
  const { ownerId } = workspace;
  const { timeZone } = await getBoundaries(ownerId);
  const range = insightRange(period, at, timeZone);
  const db = await getDb();
  const home = { project: project.title, lifeAdmin: project.lifeAdmin, outcomeId: outcome.id, outcome: outcome.title };

  const [booked, unbooked, kept, minimums] = await Promise.all([
    // Tasks booked in the period: planned is the block, actual is what you logged.
    db
      .select({ start: scheduledBlock.start, end: scheduledBlock.end, status: task.status, actualMinutes: task.actualMinutes, ...home })
      .from(scheduledBlock)
      .innerJoin(task, eq(task.id, scheduledBlock.taskId))
      .leftJoin(project, eq(project.id, task.projectId))
      .leftJoin(outcome, eq(outcome.id, project.outcomeId))
      .where(and(eq(scheduledBlock.ownerId, ownerId), gte(scheduledBlock.start, range.start), lt(scheduledBlock.start, range.end))),
    // Tasks ticked done in the period that were never on the calendar.
    db
      .select({ actualMinutes: task.actualMinutes, ...home })
      .from(task)
      .leftJoin(scheduledBlock, eq(scheduledBlock.taskId, task.id))
      .leftJoin(project, eq(project.id, task.projectId))
      .leftJoin(outcome, eq(outcome.id, project.outcomeId))
      .where(and(eq(task.ownerId, ownerId), eq(task.status, "done"), isNull(scheduledBlock.id), gte(task.doneAt, range.start), lt(task.doneAt, range.end))),
    // Whole weeks, so the minimums for a week that spills past the month still count.
    listProtectedBlocks(ownerId, { start: planningWeekOf(range.start, timeZone).start, end: planningWeekOf(new Date(range.end.getTime() - 1), timeZone).end }),
    getMinimums(ownerId),
  ]);

  let events: TimeRange[] = [];
  let calendarProblem = false;
  try {
    events = await listBusyBetween(workspace, range, timeZone);
  } catch (error) {
    console.error("[insight] listing busy time failed", error);
    calendarProblem = true;
  }

  const tasks: InsightTask[] = [
    ...booked.map((b) => ({
      home: homeOf(b),
      plannedMinutes: Math.round((b.end.getTime() - b.start.getTime()) / 60_000),
      actualMinutes: b.status === "done" ? b.actualMinutes : null,
    })),
    ...unbooked.map((u) => ({ home: homeOf(u), plannedMinutes: 0, actualMinutes: u.actualMinutes })),
  ];

  return { ...timeInsight({ range, timeZone, tasks, kept, events, minimums, now }), period, range, timeZone, calendarProblem };
}
