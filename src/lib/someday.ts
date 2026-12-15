import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq, gt, inArray } from "drizzle-orm";
import { DEFAULT_OUTCOME_CAP, outcomeCapProblems, outcomeCapReached } from "@/planning-engine";
import { getDb, schema } from "./db";
import { cleanWhy, PlanError } from "./plan";
import { cleanTitle } from "./inbox";
import { unscheduleTask } from "./schedule";
import type { Workspace } from "./workspace";

const { outcome, project, task, scheduledBlock, capacitySettings } = schema;

export async function getOutcomeCap(ownerId: string): Promise<number> {
  const db = await getDb();
  const [row] = await db.select({ cap: capacitySettings.maxActiveOutcomes }).from(capacitySettings).where(eq(capacitySettings.ownerId, ownerId));
  return row?.cap ?? DEFAULT_OUTCOME_CAP;
}

export async function saveOutcomeCap(ownerId: string, cap: number): Promise<string[]> {
  const problems = outcomeCapProblems(cap);
  if (problems.length) return problems;
  const db = await getDb();
  await db
    .insert(capacitySettings)
    .values({ ownerId, maxActiveOutcomes: cap })
    .onConflictDoUpdate({ target: capacitySettings.ownerId, set: { maxActiveOutcomes: cap, updatedAt: new Date() } });
  return [];
}

export type ActiveOutcome = { id: string; title: string };

/** "Full" means taking something on needs something else to step aside first. */
export type CapResult = { ok: true } | { ok: false; full: { cap: number; active: ActiveOutcome[] } } | { ok: false; message: string };

/** When the cap is reached: park one of the active Outcomes, or keep the new one on Someday. */
export type CapChoice = { park: string } | { someday: true };

async function activeOutcomes(ownerId: string): Promise<ActiveOutcome[]> {
  const db = await getDb();
  return db
    .select({ id: outcome.id, title: outcome.title })
    .from(outcome)
    .where(and(eq(outcome.ownerId, ownerId), eq(outcome.status, "active")))
    .orderBy(asc(outcome.createdAt));
}

/**
 * Runs `activate` only if there's room under the cap, making room first when a
 * choice says which Outcome steps aside. `onSomeday` handles "keep it on Someday instead".
 */
async function withinCap(
  workspace: Workspace,
  choice: CapChoice | undefined,
  activate: () => Promise<void>,
  onSomeday: () => Promise<void>,
  excludeId?: string,
): Promise<CapResult> {
  const cap = await getOutcomeCap(workspace.ownerId);
  const active = (await activeOutcomes(workspace.ownerId)).filter((o) => o.id !== excludeId);
  if (!outcomeCapReached(active.length, cap)) {
    await activate();
    return { ok: true };
  }
  if (!choice) return { ok: false, full: { cap, active } };
  if ("someday" in choice) {
    await onSomeday();
    return { ok: true };
  }
  if (!active.some((o) => o.id === choice.park)) return { ok: false, message: "Pick one of your active Outcomes." };
  await parkOutcome(workspace, choice.park);
  // Only one steps aside per decision; if the cap was lowered below what's active, ask again.
  if (outcomeCapReached(active.length - 1, cap)) return { ok: false, full: { cap, active: active.filter((o) => o.id !== choice.park) } };
  await activate();
  return { ok: true };
}

export async function addOutcome(workspace: Workspace, input: { title: string; why: string }, choice?: CapChoice): Promise<CapResult> {
  const title = cleanTitle(input.title);
  if (!title) return { ok: false, message: "Give it a title." };
  const db = await getDb();
  const insert = (status: "active" | "someday") =>
    db.insert(outcome).values({ id: randomUUID(), ownerId: workspace.ownerId, title, why: cleanWhy(input.why), status }).then(() => undefined);
  return withinCap(workspace, choice, () => insert("active"), () => insert("someday"));
}

export async function reactivateOutcome(workspace: Workspace, id: string, choice?: CapChoice): Promise<CapResult> {
  const db = await getDb();
  const [found] = await db.select().from(outcome).where(and(eq(outcome.id, id), eq(outcome.ownerId, workspace.ownerId)));
  if (!found) return { ok: false, message: "That Outcome doesn't exist any more." };
  if (found.status === "active") return { ok: true };
  return withinCap(
    workspace,
    choice,
    async () => {
      await db.transaction(async (tx) => {
        await tx.update(outcome).set({ status: "active", updatedAt: new Date() }).where(eq(outcome.id, id));
        // Its Projects come back with it.
        await tx
          .update(project)
          .set({ status: "active", updatedAt: new Date() })
          .where(and(eq(project.outcomeId, id), eq(project.status, "someday")));
      });
    },
    async () => undefined, // it's already on Someday
    id,
  );
}

/** What parking would take with it, so the person can confirm knowingly. */
export type ParkPreview = { projects: number; scheduledTasks: number };

async function futureBlocksIn(ownerId: string, projectIds: string[]) {
  if (projectIds.length === 0) return [];
  const db = await getDb();
  return db
    .select({ taskId: scheduledBlock.taskId })
    .from(scheduledBlock)
    .innerJoin(task, eq(task.id, scheduledBlock.taskId))
    .where(and(eq(scheduledBlock.ownerId, ownerId), inArray(task.projectId, projectIds), gt(scheduledBlock.end, new Date())));
}

async function activeProjectsOf(ownerId: string, outcomeId: string) {
  const db = await getDb();
  return db
    .select({ id: project.id })
    .from(project)
    .where(and(eq(project.ownerId, ownerId), eq(project.outcomeId, outcomeId), eq(project.status, "active")));
}

export async function previewParkOutcome(ownerId: string, outcomeId: string): Promise<ParkPreview> {
  const projects = await activeProjectsOf(ownerId, outcomeId);
  return { projects: projects.length, scheduledTasks: (await futureBlocksIn(ownerId, projects.map((p) => p.id))).length };
}

/** Takes future blocks off the calendar; the Tasks stay Ready, parked with their Project. */
async function unscheduleFuture(workspace: Workspace, projectIds: string[]) {
  for (const b of await futureBlocksIn(workspace.ownerId, projectIds)) await unscheduleTask(workspace, b.taskId);
}

/** Moves an Outcome to the Someday shelf, with its Projects. */
export async function parkOutcome(workspace: Workspace, id: string): Promise<void> {
  const db = await getDb();
  const projects = await activeProjectsOf(workspace.ownerId, id);
  await unscheduleFuture(workspace, projects.map((p) => p.id));
  await db.transaction(async (tx) => {
    await tx
      .update(outcome)
      .set({ status: "someday", updatedAt: new Date() })
      .where(and(eq(outcome.id, id), eq(outcome.ownerId, workspace.ownerId)));
    if (projects.length) {
      await tx.update(project).set({ status: "someday", updatedAt: new Date() }).where(inArray(project.id, projects.map((p) => p.id)));
    }
  });
}

export async function parkProject(workspace: Workspace, id: string): Promise<void> {
  const db = await getDb();
  await unscheduleFuture(workspace, [id]);
  await db
    .update(project)
    .set({ status: "someday", updatedAt: new Date() })
    .where(and(eq(project.id, id), eq(project.ownerId, workspace.ownerId)));
}

export async function reactivateProject(ownerId: string, id: string): Promise<void> {
  const db = await getDb();
  const [row] = await db
    .select({ project, outcomeStatus: outcome.status, outcomeTitle: outcome.title })
    .from(project)
    .leftJoin(outcome, eq(outcome.id, project.outcomeId))
    .where(and(eq(project.id, id), eq(project.ownerId, ownerId)));
  if (!row) throw new PlanError("That Project doesn't exist any more.");
  if (row.outcomeStatus === "someday") {
    throw new PlanError(`It belongs to "${row.outcomeTitle}", which is on Someday. Bring that Outcome back first.`);
  }
  await db.update(project).set({ status: "active", updatedAt: new Date() }).where(eq(project.id, id));
}

/** A Task from Someday goes back to the Inbox, to be looked at again with fresh eyes. */
export async function reactivateTask(ownerId: string, id: string): Promise<void> {
  const db = await getDb();
  await db
    .update(task)
    .set({ status: "inbox", updatedAt: new Date() })
    .where(and(eq(task.id, id), eq(task.ownerId, ownerId), eq(task.status, "someday")));
}

/** Sends a single Task to Someday, taking it off the calendar first if it's scheduled. */
export async function parkTask(workspace: Workspace, id: string): Promise<void> {
  await unscheduleTask(workspace, id);
  const db = await getDb();
  await db
    .update(task)
    .set({ status: "someday", updatedAt: new Date() })
    .where(and(eq(task.id, id), eq(task.ownerId, workspace.ownerId)));
}

export type SomedayShelf = {
  outcomes: { id: string; title: string; why: string; projects: string[] }[];
  projects: { id: string; title: string; why: string; home: string }[];
  tasks: { id: string; title: string; project: string | null }[];
};

export async function getSomedayShelf(ownerId: string): Promise<SomedayShelf> {
  const db = await getDb();
  const [outcomes, projects, tasks] = await Promise.all([
    db.select().from(outcome).where(and(eq(outcome.ownerId, ownerId), eq(outcome.status, "someday"))).orderBy(asc(outcome.updatedAt)),
    db
      .select({ project, outcomeTitle: outcome.title, outcomeStatus: outcome.status })
      .from(project)
      .leftJoin(outcome, eq(outcome.id, project.outcomeId))
      .where(and(eq(project.ownerId, ownerId), eq(project.status, "someday")))
      .orderBy(asc(project.updatedAt)),
    db
      .select({ id: task.id, title: task.title, project: project.title })
      .from(task)
      .leftJoin(project, eq(project.id, task.projectId))
      .where(and(eq(task.ownerId, ownerId), eq(task.status, "someday")))
      .orderBy(asc(task.updatedAt)),
  ]);
  return {
    outcomes: outcomes.map((o) => ({
      id: o.id,
      title: o.title,
      why: o.why,
      projects: projects.filter((p) => p.project.outcomeId === o.id).map((p) => p.project.title),
    })),
    // Projects parked on their own (their Outcome is still active, or they're Life admin).
    projects: projects
      .filter((p) => p.outcomeStatus !== "someday")
      .map((p) => ({ id: p.project.id, title: p.project.title, why: p.project.why, home: p.outcomeTitle ?? "Life admin" })),
    tasks,
  };
}
