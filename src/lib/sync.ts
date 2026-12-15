import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import type { PlannedChange } from "@/calendar-gateway";
import { checkPlacement, PROTECTED_LABEL, type OverrideKind } from "@/planning-engine";
import { getBoundaries } from "./boundaries";
import { calendarFor, plannedCalendarIdFor, plannedSyncTokenFor, rememberPlannedSyncToken } from "./calendar";
import { getDb, schema } from "./db";
import type { Workspace } from "./workspace";

const { task, scheduledBlock, syncNotice, override, protectedBlock } = schema;

export type SyncSummary = { moved: number; removed: number; intoWalls: number };

/**
 * Brings changes made in Google back into the app. Only events the app put on
 * the Planned calendar (ones with a Scheduled block) are looked at; everything
 * else is ignored. Safe to run as often as you like: the app's own writes
 * already match its blocks, so they come back as no-ops.
 */
export async function syncPlanned(workspace: Workspace): Promise<SyncSummary> {
  const summary: SyncSummary = { moved: 0, removed: 0, intoWalls: 0 };
  const { ownerId } = workspace;
  const gateway = await calendarFor(workspace, new Date());
  const calendarId = workspace.demo ? await gateway.ensurePlannedCalendar("Australia/Melbourne") : await plannedCalendarIdFor(ownerId);
  if (!calendarId) return summary; // Nothing scheduled yet, so nothing to sync.

  const token = await plannedSyncTokenFor(ownerId);
  let result = await gateway.listPlannedChanges(calendarId, token);
  let full = token === null;
  if (result.expired) {
    // Google forgot where we were up to: compare against everything instead.
    result = await gateway.listPlannedChanges(calendarId, null);
    full = true;
    if (result.expired) throw new Error("Calendar refused a full sync.");
  }

  const db = await getDb();
  const blocks = await db
    .select({ block: scheduledBlock, title: task.title, status: task.status })
    .from(scheduledBlock)
    .innerJoin(task, eq(task.id, scheduledBlock.taskId))
    .where(eq(scheduledBlock.ownerId, ownerId));
  const byEvent = new Map(blocks.map((b) => [b.block.calendarEventId, b]));
  const kept = await db.select().from(protectedBlock).where(eq(protectedBlock.ownerId, ownerId));
  const keptByEvent = new Map(kept.map((k) => [k.calendarEventId, k]));

  const changes: PlannedChange[] = [...result.changes];
  if (full) {
    // A full list only shows what exists; anything of ours that's missing was deleted.
    const present = new Set(result.changes.map((c) => c.eventId));
    for (const eventId of [...byEvent.keys(), ...keptByEvent.keys()]) if (!present.has(eventId)) changes.push({ eventId, kind: "deleted" });
  }

  const boundaries = await getBoundaries(ownerId);
  const now = new Date();
  for (const change of changes) {
    const keep = keptByEvent.get(change.eventId);
    if (keep) {
      // Play and Faith blocks follow Google too. A delete there is noted, so it isn't lost silently.
      if (change.kind === "deleted") {
        await db.delete(protectedBlock).where(eq(protectedBlock.id, keep.id));
        await db.insert(syncNotice).values({ id: randomUUID(), ownerId, taskId: null, taskTitle: PROTECTED_LABEL[keep.kind], kind: "removed" });
        keptByEvent.delete(change.eventId);
        summary.removed++;
      } else if (change.start.getTime() !== keep.start.getTime() || change.end.getTime() !== keep.end.getTime()) {
        await db.update(protectedBlock).set({ start: change.start, end: change.end, updatedAt: now }).where(eq(protectedBlock.id, keep.id));
        keptByEvent.set(change.eventId, { ...keep, start: change.start, end: change.end });
        summary.moved++;
      }
      continue;
    }
    const found = byEvent.get(change.eventId);
    if (!found) continue; // Not one of ours, or already handled.
    const { block, title } = found;

    if (found.status === "done") {
      // A done Task's block is only a record now: follow Google quietly.
      if (change.kind === "deleted") await db.delete(scheduledBlock).where(eq(scheduledBlock.id, block.id));
      else await db.update(scheduledBlock).set({ start: change.start, end: change.end, updatedAt: now }).where(eq(scheduledBlock.id, block.id));
      byEvent.delete(change.eventId);
      continue;
    }

    if (change.kind === "deleted") {
      await db.transaction(async (tx) => {
        await tx.delete(scheduledBlock).where(eq(scheduledBlock.id, block.id));
        await tx.update(task).set({ status: "ready", updatedAt: now }).where(eq(task.id, block.taskId));
        await tx.delete(syncNotice).where(and(eq(syncNotice.taskId, block.taskId), isNull(syncNotice.resolvedAt)));
        await tx.insert(syncNotice).values({ id: randomUUID(), ownerId, taskId: block.taskId, taskTitle: title, kind: "removed" });
      });
      byEvent.delete(change.eventId);
      summary.removed++;
      continue;
    }

    if (change.start.getTime() === block.start.getTime() && change.end.getTime() === block.end.getTime()) continue;

    const placement = checkPlacement(boundaries, { start: change.start, end: change.end }, [...keptByEvent.values()]);
    await db.transaction(async (tx) => {
      await tx.update(scheduledBlock).set({ start: change.start, end: change.end, updatedAt: now }).where(eq(scheduledBlock.id, block.id));
      // An older question about where this block was is out of date now.
      await tx
        .delete(syncNotice)
        .where(and(eq(syncNotice.taskId, block.taskId), eq(syncNotice.kind, "moved-into-wall"), isNull(syncNotice.resolvedAt)));
      if (!placement.allowed) {
        await tx.insert(syncNotice).values({
          id: randomUUID(),
          ownerId,
          taskId: block.taskId,
          taskTitle: title,
          kind: "moved-into-wall",
          wallLabel: placement.reason,
          overrideKind: placement.overrideKind,
          start: change.start,
          end: change.end,
        });
      }
    });
    byEvent.set(change.eventId, { ...found, block: { ...block, start: change.start, end: change.end } });
    summary.moved++;
    if (!placement.allowed) summary.intoWalls++;
  }

  await rememberPlannedSyncToken(ownerId, result.nextSyncToken);
  return summary;
}

/** Runs a sync without ever breaking the page: if Google is unreachable, the app shows what it last knew. */
export async function syncPlannedQuietly(workspace: Workspace): Promise<void> {
  try {
    await syncPlanned(workspace);
  } catch (error) {
    console.error("[sync] syncing the Planned calendar failed", error);
  }
}

export type SyncNoticeView = {
  id: string;
  kind: "removed" | "moved-into-wall";
  taskId: string | null;
  taskTitle: string;
  wallLabel: string | null;
  start: Date | null;
  end: Date | null;
};

export async function listSyncNotices(ownerId: string): Promise<SyncNoticeView[]> {
  const db = await getDb();
  return db
    .select({
      id: syncNotice.id,
      kind: syncNotice.kind,
      taskId: syncNotice.taskId,
      taskTitle: syncNotice.taskTitle,
      wallLabel: syncNotice.wallLabel,
      start: syncNotice.start,
      end: syncNotice.end,
    })
    .from(syncNotice)
    .where(and(eq(syncNotice.ownerId, ownerId), isNull(syncNotice.resolvedAt)))
    .orderBy(syncNotice.createdAt);
}

export async function dismissSyncNotice(ownerId: string, noticeId: string): Promise<void> {
  const db = await getDb();
  await db
    .update(syncNotice)
    .set({ resolvedAt: new Date() })
    .where(and(eq(syncNotice.id, noticeId), eq(syncNotice.ownerId, ownerId), eq(syncNotice.kind, "removed")));
}

/** Answers "why is this in a Wall?" for a block moved there in Google, recording it as an Override. */
export async function explainSyncNotice(ownerId: string, noticeId: string, reason: string): Promise<{ ok: boolean; message?: string }> {
  const text = reason.trim();
  if (!text) return { ok: false, message: "Add a short reason so future you knows why." };
  const db = await getDb();
  const [notice] = await db
    .select()
    .from(syncNotice)
    .where(and(eq(syncNotice.id, noticeId), eq(syncNotice.ownerId, ownerId), isNull(syncNotice.resolvedAt)));
  if (!notice || notice.kind !== "moved-into-wall" || !notice.start || !notice.end) return { ok: true };
  await db.transaction(async (tx) => {
    await tx.insert(override).values({
      id: randomUUID(),
      ownerId,
      taskId: notice.taskId,
      taskTitle: notice.taskTitle,
      kind: (notice.overrideKind ?? "weekday-wall") as OverrideKind,
      wallLabel: notice.wallLabel ?? "a Wall",
      reason: text.slice(0, 1000),
      start: notice.start!,
      end: notice.end!,
    });
    await tx.update(syncNotice).set({ resolvedAt: new Date() }).where(eq(syncNotice.id, notice.id));
  });
  return { ok: true };
}
