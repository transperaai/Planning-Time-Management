import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, gte, isNull, lt } from "drizzle-orm";
import { bufferedMinutes, checkPlacement, type OverrideKind } from "@/planning-engine";
import { getBoundaries } from "./boundaries";
import { calendarFor, rememberPlannedCalendar } from "./calendar";
import { getCapacitySettings } from "./capacity";
import { listProtectedBlocks } from "./protected";
import { getDb, schema } from "./db";
import type { Workspace } from "./workspace";

const { task, scheduledBlock, override, syncNotice } = schema;

export class ScheduleError extends Error {}

export type ScheduleResult =
  | { ok: true }
  | { ok: false; wall: { reason: string; overrideKind: OverrideKind } }
  | { ok: false; message: string };

export type ScheduledBlockView = {
  taskId: string;
  title: string;
  start: Date;
  end: Date;
  estimateMinutes: number;
  /** Done Tasks keep their block as a record of the past. */
  done: boolean;
  actualMinutes: number | null;
};

export async function listScheduledBlocks(ownerId: string, range: { start: Date; end: Date }): Promise<ScheduledBlockView[]> {
  const db = await getDb();
  const rows = await db
    .select({
      taskId: scheduledBlock.taskId,
      title: task.title,
      start: scheduledBlock.start,
      end: scheduledBlock.end,
      estimateMinutes: task.estimateMinutes,
      status: task.status,
      actualMinutes: task.actualMinutes,
    })
    .from(scheduledBlock)
    .innerJoin(task, eq(task.id, scheduledBlock.taskId))
    .where(and(eq(scheduledBlock.ownerId, ownerId), lt(scheduledBlock.start, range.end), gte(scheduledBlock.end, range.start)));
  return rows.map(({ status, ...r }) => ({ ...r, estimateMinutes: r.estimateMinutes ?? 0, done: status === "done" }));
}

type PlaceInput = { taskId: string; start: Date; overrideReason?: string };

/**
 * Puts a Ready Task on the calendar, or moves an already Scheduled one.
 * Walls refuse the placement unless an Override reason is given.
 */
export async function placeTask(workspace: Workspace, input: PlaceInput): Promise<ScheduleResult> {
  const { ownerId } = workspace;
  const db = await getDb();
  const [row] = await db
    .select()
    .from(task)
    .leftJoin(scheduledBlock, eq(scheduledBlock.taskId, task.id))
    .where(and(eq(task.id, input.taskId), eq(task.ownerId, ownerId)));
  if (!row) return { ok: false, message: "That Task doesn't exist any more." };
  const t = row.task;
  const existing = row.scheduled_block;
  if (t.status === "done") return { ok: false, message: "That one's done. Its block stays as a record." };
  if (!existing && t.status !== "ready") return { ok: false, message: "Only Ready Tasks can go on the calendar." };
  if (!t.estimateMinutes) return { ok: false, message: "This Task needs an Estimate first." };

  const start = new Date(Math.round(input.start.getTime() / 60_000) * 60_000);
  const { bufferPercent } = await getCapacitySettings(ownerId);
  // A move keeps the block's length (it may have been booked under an older Buffer, or stretched in Google).
  const length = existing ? existing.end.getTime() - existing.start.getTime() : bufferedMinutes(t.estimateMinutes, bufferPercent) * 60_000;
  const end = new Date(start.getTime() + length);
  const boundaries = await getBoundaries(ownerId);
  const keep = await listProtectedBlocks(ownerId, { start, end });
  const placement = checkPlacement(boundaries, { start, end }, keep);

  const reason = input.overrideReason?.trim();
  if (!placement.allowed && !reason) {
    return { ok: false, wall: { reason: placement.reason, overrideKind: placement.overrideKind } };
  }

  const gateway = await calendarFor(workspace, start);
  const calendarId = await gateway.ensurePlannedCalendar(boundaries.timeZone);
  if (!workspace.demo) await rememberPlannedCalendar(ownerId, calendarId);

  const now = new Date();
  if (existing) {
    await gateway.movePlannedEvent(calendarId, existing.calendarEventId, { start, end, timeZone: boundaries.timeZone });
    await db.update(scheduledBlock).set({ start, end, updatedAt: now }).where(eq(scheduledBlock.id, existing.id));
    await clearWallQuestions(t.id);
  } else {
    const eventId = await gateway.createPlannedEvent(calendarId, {
      title: t.title,
      description: t.why || undefined,
      start,
      end,
      timeZone: boundaries.timeZone,
    });
    await db.transaction(async (tx) => {
      await tx.insert(scheduledBlock).values({ id: randomUUID(), ownerId, taskId: t.id, start, end, calendarEventId: eventId });
      await tx.update(task).set({ status: "scheduled", updatedAt: now }).where(eq(task.id, t.id));
    });
  }

  if (!placement.allowed && reason) {
    await db.insert(override).values({
      id: randomUUID(),
      ownerId,
      taskId: t.id,
      taskTitle: t.title,
      kind: placement.overrideKind,
      wallLabel: placement.reason,
      reason: reason.slice(0, 1000),
      start,
      end,
    });
  }
  return { ok: true };
}

/** Takes a Task off the calendar: deletes its Planned event and puts it back to Ready. */
export async function unscheduleTask(workspace: Workspace, taskId: string): Promise<void> {
  const { ownerId } = workspace;
  const db = await getDb();
  const [block] = await db
    .select()
    .from(scheduledBlock)
    .where(and(eq(scheduledBlock.taskId, taskId), eq(scheduledBlock.ownerId, ownerId)));
  if (!block) return;
  const boundaries = await getBoundaries(ownerId);
  const gateway = await calendarFor(workspace, block.start);
  const calendarId = await gateway.ensurePlannedCalendar(boundaries.timeZone);
  await gateway.deletePlannedEvent(calendarId, block.calendarEventId);
  await db.transaction(async (tx) => {
    await tx.delete(scheduledBlock).where(eq(scheduledBlock.id, block.id));
    await tx.update(task).set({ status: "ready", updatedAt: new Date() }).where(eq(task.id, taskId));
  });
  await clearWallQuestions(taskId);
}

/** Once a block is moved or removed in the app, a pending "why is this in a Wall?" no longer applies. */
async function clearWallQuestions(taskId: string): Promise<void> {
  const db = await getDb();
  await db
    .delete(syncNotice)
    .where(and(eq(syncNotice.taskId, taskId), eq(syncNotice.kind, "moved-into-wall"), isNull(syncNotice.resolvedAt)));
}
