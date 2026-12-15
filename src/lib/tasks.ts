import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, ne, or } from "drizzle-orm";
import { MAX_TASK_MINUTES, readyProblems } from "@/planning-engine";
import { getDb, schema } from "./db";
import type { TaskStatus } from "./db/schema";
import { cleanTitle } from "./inbox";

const { task, step, project } = schema;

export class TaskError extends Error {}

export type StepInput = { id?: string; text: string; done: boolean };
export type TaskDetail = {
  id: string;
  title: string;
  status: TaskStatus;
  why: string;
  projectId: string | null;
  estimateMinutes: number | null;
  dueDate: string | null;
  dueKind: "hard" | "soft";
  actualMinutes: number | null;
  steps: { id: string; text: string; done: boolean }[];
};
export type TaskInput = Omit<TaskDetail, "id" | "status" | "steps" | "actualMinutes"> & { steps: StepInput[] };
export type TaskSummary = Pick<TaskDetail, "id" | "title" | "status" | "projectId" | "estimateMinutes" | "dueDate" | "dueKind" | "actualMinutes"> & {
  doneAt: Date | null;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export async function getTask(ownerId: string, id: string): Promise<TaskDetail | null> {
  const db = await getDb();
  const [row] = await db.select().from(task).where(and(eq(task.id, id), eq(task.ownerId, ownerId)));
  if (!row) return null;
  const steps = await db
    .select({ id: step.id, text: step.text, done: step.done })
    .from(step)
    .where(eq(step.taskId, id))
    .orderBy(asc(step.position));
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    why: row.why,
    projectId: row.projectId,
    estimateMinutes: row.estimateMinutes,
    dueDate: row.dueDate,
    dueKind: row.dueKind,
    actualMinutes: row.actualMinutes,
    steps,
  };
}

export async function listTasks(ownerId: string, statuses: TaskStatus[]): Promise<TaskSummary[]> {
  const db = await getDb();
  return db
    .select({
      id: task.id,
      title: task.title,
      status: task.status,
      projectId: task.projectId,
      estimateMinutes: task.estimateMinutes,
      dueDate: task.dueDate,
      dueKind: task.dueKind,
      actualMinutes: task.actualMinutes,
      doneAt: task.doneAt,
    })
    .from(task)
    .leftJoin(project, eq(project.id, task.projectId))
    // Tasks in a Project parked on Someday are parked with it.
    .where(and(eq(task.ownerId, ownerId), inArray(task.status, statuses), or(isNull(project.status), ne(project.status, "someday"))))
    .orderBy(desc(task.createdAt));
}

async function assertProject(ownerId: string, projectId: string | null) {
  if (!projectId) return;
  const db = await getDb();
  const [found] = await db
    .select({ id: project.id })
    .from(project)
    .where(and(eq(project.id, projectId), eq(project.ownerId, ownerId)));
  if (!found) throw new TaskError("That Project doesn't exist any more.");
}

function clean(input: TaskInput) {
  const title = cleanTitle(input.title);
  if (!title) throw new TaskError("Give it a title.");
  if (input.estimateMinutes !== null && !(Number.isInteger(input.estimateMinutes) && input.estimateMinutes > 0)) {
    throw new TaskError("The Estimate needs to be a length of time, like 45m or 1.5h.");
  }
  if (input.dueDate !== null && !DATE.test(input.dueDate)) throw new TaskError("That due date doesn't look right.");
  return {
    title,
    why: input.why.trim().slice(0, 2000),
    projectId: input.projectId || null,
    estimateMinutes: input.estimateMinutes,
    dueDate: input.dueDate || null,
    dueKind: input.dueKind === "hard" ? ("hard" as const) : ("soft" as const),
    steps: input.steps
      .map((s) => ({ text: s.text.replace(/\s+/g, " ").trim().slice(0, 300), done: Boolean(s.done) }))
      .filter((s) => s.text),
  };
}

/** Saves every field and the Steps (in the given order). Optionally changes status in the same write. */
export async function saveTask(ownerId: string, id: string, input: TaskInput, status?: TaskStatus): Promise<void> {
  const values = clean(input);
  await assertProject(ownerId, values.projectId);
  if (status === "ready") {
    const problems = readyProblems(values);
    if (problems.length) throw new TaskError(problems.map((p) => p.message).join(". ") + ".");
  }
  const db = await getDb();
  await db.transaction(async (tx) => {
    const { steps, ...fields } = values;
    const updated = await tx
      .update(task)
      .set({ ...fields, ...(status ? { status } : {}), updatedAt: new Date() })
      .where(and(eq(task.id, id), eq(task.ownerId, ownerId)))
      .returning({ id: task.id });
    if (!updated.length) throw new TaskError("That Task doesn't exist any more.");
    await tx.delete(step).where(eq(step.taskId, id));
    if (steps.length) {
      await tx.insert(step).values(steps.map((s, position) => ({ id: randomUUID(), taskId: id, position, ...s })));
    }
  });
}

export async function setTaskStatus(ownerId: string, id: string, status: TaskStatus): Promise<void> {
  const db = await getDb();
  await db
    .update(task)
    .set({ status, updatedAt: new Date() })
    .where(and(eq(task.id, id), eq(task.ownerId, ownerId)));
}

export async function deleteTask(ownerId: string, id: string): Promise<void> {
  const db = await getDb();
  await db.delete(task).where(and(eq(task.id, id), eq(task.ownerId, ownerId)));
}

/**
 * Splits a big Task into sibling Tasks in the same Project. The original Task becomes
 * the first part (keeping its Why and Steps); the rest are new and wait in the Inbox.
 */
export async function splitTask(
  ownerId: string,
  id: string,
  parts: { title: string; estimateMinutes: number }[],
): Promise<void> {
  const cleaned = parts.map((p) => ({ title: cleanTitle(p.title), estimateMinutes: p.estimateMinutes }));
  if (cleaned.length < 2) throw new TaskError("Split it into at least two Tasks.");
  for (const p of cleaned) {
    if (!p.title) throw new TaskError("Every part needs a title.");
    if (!(Number.isInteger(p.estimateMinutes) && p.estimateMinutes > 0 && p.estimateMinutes <= MAX_TASK_MINUTES)) {
      throw new TaskError("Each part needs an Estimate of 3 hours or less.");
    }
  }
  const db = await getDb();
  const [original] = await db.select().from(task).where(and(eq(task.id, id), eq(task.ownerId, ownerId)));
  if (!original) throw new TaskError("That Task doesn't exist any more.");

  const now = Date.now();
  await db.transaction(async (tx) => {
    const [first, ...rest] = cleaned;
    await tx
      .update(task)
      .set({ title: first.title!, estimateMinutes: first.estimateMinutes, updatedAt: new Date(now) })
      .where(eq(task.id, id));
    await tx.insert(task).values(
      rest.map((p, i) => ({
        id: randomUUID(),
        ownerId,
        title: p.title!,
        status: "inbox" as const,
        projectId: original.projectId,
        estimateMinutes: p.estimateMinutes,
        dueDate: original.dueDate,
        dueKind: original.dueKind,
        // Just before the original in "newest first" order, keeping part order.
        createdAt: new Date(original.createdAt.getTime() - (i + 1)),
        updatedAt: new Date(now),
      })),
    );
  });
}

/** The most an actual can be: a long day, to catch typos like "100h". */
const MAX_ACTUAL_MINUTES = 24 * 60;

/**
 * Ticks a Task done, with how long it really took (or null to skip). Its
 * calendar block stays, as a record of the past. Ticking again updates the actual.
 */
export async function markDone(ownerId: string, id: string, actualMinutes: number | null): Promise<void> {
  if (actualMinutes !== null && !(Number.isInteger(actualMinutes) && actualMinutes > 0 && actualMinutes <= MAX_ACTUAL_MINUTES)) {
    throw new TaskError("That doesn't look like a length of time. Try 1h40 or 95m, or skip it.");
  }
  const db = await getDb();
  const [row] = await db.select({ doneAt: task.doneAt }).from(task).where(and(eq(task.id, id), eq(task.ownerId, ownerId)));
  if (!row) throw new TaskError("That Task doesn't exist any more.");
  await db
    .update(task)
    .set({ status: "done", actualMinutes, doneAt: row.doneAt ?? new Date(), updatedAt: new Date() })
    .where(eq(task.id, id));
}

/** Un-ticks a done Task: back to Scheduled if it still has a block, otherwise Ready. */
export async function reopenTask(ownerId: string, id: string): Promise<void> {
  const db = await getDb();
  const [row] = await db
    .select({ blockId: schema.scheduledBlock.id })
    .from(task)
    .leftJoin(schema.scheduledBlock, eq(schema.scheduledBlock.taskId, task.id))
    .where(and(eq(task.id, id), eq(task.ownerId, ownerId), eq(task.status, "done")));
  if (!row) return;
  await db
    .update(task)
    .set({ status: row.blockId ? "scheduled" : "ready", actualMinutes: null, doneAt: null, updatedAt: new Date() })
    .where(eq(task.id, id));
}
