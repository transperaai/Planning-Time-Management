import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, gt, inArray, isNotNull, isNull, ne, or } from "drizzle-orm";
import { DateTime } from "luxon";
import {
  bufferedMinutes,
  capacityGate,
  dailyCapacity,
  formatEstimate,
  MAX_TASK_MINUTES,
  readyProblems,
  type Commitment,
  type Gate,
} from "@/planning-engine";
import { getBoundaries } from "./boundaries";
import { listBusyBetween } from "./calendar";
import { getCapacitySettings } from "./capacity";
import { getDb, schema } from "./db";
import { listProtectedBlocks } from "./protected";
import { cleanTitle } from "./inbox";
import { unscheduleTask } from "./schedule";
import { saveTask, setTaskStatus, TaskError, type TaskInput } from "./tasks";
import type { Workspace } from "./workspace";

const { task, scheduledBlock, capacityDecision } = schema;

/** How far past the due date to look for a date that fits. */
const PUSH_HORIZON_WEEKS = 8;

export type GateDecision =
  | { kind: "drop"; taskIds: string[]; to: "someday" | "dropped" }
  | { kind: "push"; dueDate: string }
  | { kind: "shrink"; estimateMinutes: number; splitTitle?: string };

export type GateResult =
  | { ok: true; gate: Gate | null }
  | { ok: false; gate: Gate; message?: string }
  | { ok: false; message: string };

type Draft = { estimateMinutes: number; dueDate: string; dueKind: "hard" | "soft" };

/**
 * Everything the gate and Quotes need: plannable minutes per day from now to
 * `until`, and work already promised. `skip` leaves Tasks out (the one being
 * checked, or ones pretend-dropped).
 */
export async function planningInputs(workspace: Workspace, until: string, skip: Set<string> = new Set(), now = new Date()) {
  const { ownerId } = workspace;
  const [boundaries, settings] = await Promise.all([getBoundaries(ownerId), getCapacitySettings(ownerId)]);
  const zone = boundaries.timeZone;
  const end = DateTime.fromISO(until, { zone }).plus({ days: 1 }).toJSDate();

  const db = await getDb();
  const [events, kept, blocks, ready] = await Promise.all([
    listBusyBetween(workspace, { start: now, end }, zone),
    listProtectedBlocks(ownerId, { start: now, end }),
    db
      .select({ taskId: scheduledBlock.taskId, title: task.title, start: scheduledBlock.start, end: scheduledBlock.end })
      .from(scheduledBlock)
      .innerJoin(task, eq(task.id, scheduledBlock.taskId))
      .where(and(eq(scheduledBlock.ownerId, ownerId), gt(scheduledBlock.end, now), ne(task.status, "done"))),
    db
      .select({ id: task.id, title: task.title, estimateMinutes: task.estimateMinutes, dueDate: task.dueDate })
      .from(task)
      .leftJoin(schema.project, eq(schema.project.id, task.projectId))
      .where(
        and(
          eq(task.ownerId, ownerId),
          eq(task.status, "ready"),
          isNotNull(task.dueDate),
          or(isNull(schema.project.status), ne(schema.project.status, "someday")),
        ),
      ),
  ]);

  const commitments: Commitment[] = [
    ...blocks
      .filter((b) => !skip.has(b.taskId))
      .map((b) => {
        const start = b.start > now ? b.start : now;
        return {
          id: b.taskId,
          title: b.title,
          minutes: Math.round((b.end.getTime() - start.getTime()) / 60_000),
          date: DateTime.fromJSDate(start, { zone }).toISODate()!,
          kind: "scheduled" as const,
        };
      }),
    ...ready
      .filter((t) => !skip.has(t.id) && t.estimateMinutes)
      .map((t) => ({
        id: t.id,
        title: t.title,
        minutes: bufferedMinutes(t.estimateMinutes!, settings.bufferPercent),
        date: t.dueDate!,
        kind: "ready" as const,
      })),
  ];

  // Play and Faith blocks in work hours aren't free for work.
  const busy = [...events, ...kept];
  return { settings, zone, days: dailyCapacity({ boundaries, settings, busy, now, until }), commitments };
}

/** The Capacity gate for one Task, as if it were Ready with this draft. `excluding` pretends those Tasks were dropped. */
export async function gateFor(workspace: Workspace, taskId: string, draft: Draft, excluding: string[] = [], now = new Date()): Promise<Gate> {
  const zone = (await getBoundaries(workspace.ownerId)).timeZone;
  const today = DateTime.fromJSDate(now, { zone }).toISODate()!;
  const from = draft.dueDate > today ? draft.dueDate : today;
  const until = DateTime.fromISO(from, { zone }).plus({ weeks: PUSH_HORIZON_WEEKS }).toISODate()!;
  const { settings, days, commitments } = await planningInputs(workspace, until, new Set([taskId, ...excluding]), now);
  return capacityGate({
    needMinutes: bufferedMinutes(draft.estimateMinutes, settings.bufferPercent),
    dueDate: draft.dueDate,
    dueKind: draft.dueKind,
    days,
    commitments,
  });
}

/**
 * Marks a Task Ready, through the Capacity gate when it has a due date. If it
 * doesn't fit, nothing is saved until a decision (drop, push or shrink) makes it fit.
 */
export async function markReady(workspace: Workspace, taskId: string, input: TaskInput, decision?: GateDecision): Promise<GateResult> {
  const { ownerId } = workspace;
  try {
    const problems = readyProblems({ projectId: input.projectId, estimateMinutes: input.estimateMinutes });
    if (problems.length) throw new TaskError(problems.map((p) => p.message).join(". ") + ".");
    if (!input.dueDate || !input.estimateMinutes) {
      await saveTask(ownerId, taskId, input, "ready");
      return { ok: true, gate: null };
    }
    const draft: Draft = { estimateMinutes: input.estimateMinutes, dueDate: input.dueDate, dueKind: input.dueKind };
    const before = await gateFor(workspace, taskId, draft);
    if (!decision) {
      if (!before.fits) return { ok: false, gate: before };
      await saveTask(ownerId, taskId, input, "ready");
      return { ok: true, gate: before };
    }

    const title = cleanTitle(input.title) || "This Task";
    let after: Gate;
    let detail: string;
    let final = input;

    if (decision.kind === "drop") {
      const ids = [...new Set(decision.taskIds)].filter((id) => id !== taskId);
      if (ids.length === 0) return { ok: false, gate: before, message: "Pick at least one thing to drop." };
      const db = await getDb();
      const chosen = await db
        .select({ id: task.id, title: task.title })
        .from(task)
        .where(and(eq(task.ownerId, ownerId), inArray(task.id, ids)));
      after = await gateFor(workspace, taskId, draft, chosen.map((c) => c.id));
      if (!after.fits) return { ok: false, gate: after, message: `That frees some time, but it still needs ${formatEstimate(after.shortMinutes)} more.` };
      for (const c of chosen) {
        await unscheduleTask(workspace, c.id);
        await setTaskStatus(ownerId, c.id, decision.to);
      }
      detail = `Moved ${chosen.map((c) => c.title).join(", ")} to ${decision.to === "someday" ? "Someday" : "Dropped"}`;
    } else if (decision.kind === "push") {
      if (input.dueKind === "hard") return { ok: false, gate: before, message: "This is a hard date, so it can't move. Drop something or shrink it instead." };
      if (!/^\d{4}-\d{2}-\d{2}$/.test(decision.dueDate) || decision.dueDate <= input.dueDate) {
        return { ok: false, gate: before, message: "Pick a date after the current due date." };
      }
      after = await gateFor(workspace, taskId, { ...draft, dueDate: decision.dueDate });
      if (!after.fits) return { ok: false, gate: after, message: "That date still doesn't fit. Try a later one." };
      final = { ...input, dueDate: decision.dueDate };
      detail = `Pushed the due date from ${friendlyDate(input.dueDate)} to ${friendlyDate(decision.dueDate)}`;
    } else {
      const smaller = Math.round(decision.estimateMinutes);
      if (!(smaller > 0 && smaller < input.estimateMinutes)) {
        return { ok: false, gate: before, message: `Pick an Estimate smaller than ${formatEstimate(input.estimateMinutes)}.` };
      }
      after = await gateFor(workspace, taskId, { ...draft, estimateMinutes: smaller });
      if (!after.fits) return { ok: false, gate: after, message: `Still ${formatEstimate(after.shortMinutes)} short. Try smaller.` };
      final = { ...input, estimateMinutes: smaller };
      const cut = input.estimateMinutes - smaller;
      const splitTitle = decision.splitTitle ? cleanTitle(decision.splitTitle) : "";
      if (splitTitle) {
        if (cut > MAX_TASK_MINUTES) throw new TaskError("The part for Someday needs to be 3 hours or less.");
        const db = await getDb();
        await db.insert(task).values({
          id: randomUUID(),
          ownerId,
          title: splitTitle,
          status: "someday",
          projectId: input.projectId,
          estimateMinutes: cut,
        });
        detail = `Shrank it from ${formatEstimate(input.estimateMinutes)} to ${formatEstimate(smaller)}, with "${splitTitle}" (${formatEstimate(cut)}) to Someday`;
      } else {
        detail = `Shrank it from ${formatEstimate(input.estimateMinutes)} to ${formatEstimate(smaller)}`;
      }
    }

    await saveTask(ownerId, taskId, final, "ready");
    const db = await getDb();
    await db.insert(capacityDecision).values({
      id: randomUUID(),
      ownerId,
      taskId,
      taskTitle: title,
      kind: decision.kind,
      needMinutes: before.needMinutes,
      freeMinutes: before.freeMinutes,
      detail,
    });
    return { ok: true, gate: after };
  } catch (error) {
    if (error instanceof TaskError) return { ok: false, message: error.message };
    throw error;
  }
}

function friendlyDate(iso: string): string {
  return DateTime.fromISO(iso).toFormat("ccc d LLL");
}

export async function listCapacityDecisions(ownerId: string) {
  const db = await getDb();
  return db.select().from(capacityDecision).where(eq(capacityDecision.ownerId, ownerId)).orderBy(capacityDecision.createdAt);
}
