import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq, gt, lt } from "drizzle-orm";
import {
  DEFAULT_MINIMUMS,
  minimumProblems,
  PROTECTED_BLOCK_MINUTES,
  PROTECTED_LABEL,
  protectedMoveNeedsReason,
  type Minimums,
  type ProtectedKind,
} from "@/planning-engine";
import { getBoundaries } from "./boundaries";
import { calendarFor, rememberPlannedCalendar } from "./calendar";
import { getDb, schema } from "./db";
import type { Workspace } from "./workspace";

const { protectedBlock, override, capacitySettings } = schema;

export type ProtectedBlockView = { id: string; kind: ProtectedKind; start: Date; end: Date };

export async function getMinimums(ownerId: string): Promise<Minimums> {
  const db = await getDb();
  const [row] = await db.select().from(capacitySettings).where(eq(capacitySettings.ownerId, ownerId));
  return row ? { play: row.playMinimumMinutes, faith: row.faithMinimumMinutes } : { ...DEFAULT_MINIMUMS };
}

export async function saveMinimums(ownerId: string, m: Minimums): Promise<string[]> {
  const problems = minimumProblems(m);
  if (problems.length) return problems;
  const db = await getDb();
  const values = { playMinimumMinutes: m.play, faithMinimumMinutes: m.faith };
  await db
    .insert(capacitySettings)
    .values({ ownerId, ...values })
    .onConflictDoUpdate({ target: capacitySettings.ownerId, set: { ...values, updatedAt: new Date() } });
  return [];
}

export async function listProtectedBlocks(ownerId: string, range: { start: Date; end: Date }): Promise<ProtectedBlockView[]> {
  const db = await getDb();
  return db
    .select({ id: protectedBlock.id, kind: protectedBlock.kind, start: protectedBlock.start, end: protectedBlock.end })
    .from(protectedBlock)
    .where(and(eq(protectedBlock.ownerId, ownerId), lt(protectedBlock.start, range.end), gt(protectedBlock.end, range.start)))
    .orderBy(asc(protectedBlock.start));
}

export type ProtectedResult = { ok: true } | { ok: false; needsReason: true } | { ok: false; message: string };

/** Puts a new Play or Faith block on the week (any time, evenings and weekends included). */
export async function addProtectedBlock(workspace: Workspace, kind: ProtectedKind, at: Date): Promise<ProtectedResult> {
  const start = new Date(Math.round(at.getTime() / 60_000) * 60_000);
  const end = new Date(start.getTime() + PROTECTED_BLOCK_MINUTES[kind] * 60_000);
  const { timeZone } = await getBoundaries(workspace.ownerId);
  const gateway = await calendarFor(workspace, start);
  const calendarId = await gateway.ensurePlannedCalendar(timeZone);
  if (!workspace.demo) await rememberPlannedCalendar(workspace.ownerId, calendarId);
  const eventId = await gateway.createPlannedEvent(calendarId, { title: PROTECTED_LABEL[kind], start, end, timeZone });
  const db = await getDb();
  await db.insert(protectedBlock).values({ id: randomUUID(), ownerId: workspace.ownerId, kind, start, end, calendarEventId: eventId });
  return { ok: true };
}

async function findBlock(ownerId: string, id: string) {
  const db = await getDb();
  const [row] = await db.select().from(protectedBlock).where(and(eq(protectedBlock.id, id), eq(protectedBlock.ownerId, ownerId)));
  return row ?? null;
}

async function logOverride(ownerId: string, kind: ProtectedKind, wallLabel: string, reason: string, start: Date, end: Date) {
  const db = await getDb();
  await db.insert(override).values({
    id: randomUUID(),
    ownerId,
    taskId: null,
    taskTitle: PROTECTED_LABEL[kind],
    kind: "play-faith",
    wallLabel,
    reason: reason.slice(0, 1000),
    start,
    end,
  });
}

/** Moving within the week is free. Moving it to another week needs a reason, logged as an Override. */
export async function moveProtectedBlock(workspace: Workspace, id: string, at: Date, reason?: string): Promise<ProtectedResult> {
  const block = await findBlock(workspace.ownerId, id);
  if (!block) return { ok: false, message: "That block isn't on your calendar any more." };
  const { timeZone } = await getBoundaries(workspace.ownerId);
  const start = new Date(Math.round(at.getTime() / 60_000) * 60_000);
  const end = new Date(start.getTime() + (block.end.getTime() - block.start.getTime()));
  const why = reason?.trim();
  const leavingWeek = protectedMoveNeedsReason(block.start, start, timeZone);
  if (leavingWeek && !why) return { ok: false, needsReason: true };

  const gateway = await calendarFor(workspace, start);
  const calendarId = await gateway.ensurePlannedCalendar(timeZone);
  await gateway.movePlannedEvent(calendarId, block.calendarEventId, { start, end, timeZone });
  const db = await getDb();
  await db.update(protectedBlock).set({ start, end, updatedAt: new Date() }).where(eq(protectedBlock.id, id));
  if (leavingWeek) await logOverride(workspace.ownerId, block.kind, `Moved ${PROTECTED_LABEL[block.kind]} to another week`, why!, block.start, block.end);
  return { ok: true };
}

/** Giving up a Play or Faith block always needs a reason, logged as an Override. */
export async function removeProtectedBlock(workspace: Workspace, id: string, reason: string): Promise<ProtectedResult> {
  const why = reason.trim();
  if (!why) return { ok: false, needsReason: true };
  const block = await findBlock(workspace.ownerId, id);
  if (!block) return { ok: true };
  const { timeZone } = await getBoundaries(workspace.ownerId);
  const gateway = await calendarFor(workspace, block.start);
  const calendarId = await gateway.ensurePlannedCalendar(timeZone);
  await gateway.deletePlannedEvent(calendarId, block.calendarEventId);
  const db = await getDb();
  await db.delete(protectedBlock).where(eq(protectedBlock.id, id));
  await logOverride(workspace.ownerId, block.kind, `Gave up ${PROTECTED_LABEL[block.kind]}`, why, block.start, block.end);
  return { ok: true };
}
