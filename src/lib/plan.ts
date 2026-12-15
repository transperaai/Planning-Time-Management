import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { getDb, schema } from "./db";
import { cleanTitle } from "./inbox";

const { outcome, project } = schema;

/** Where a Project lives: under an Outcome, or in Life admin. Always exactly one. */
export type ProjectHome = { kind: "outcome"; outcomeId: string } | { kind: "life-admin" };

export type PlanProject = { id: string; title: string; why: string; home: ProjectHome };
export type PlanOutcome = { id: string; title: string; why: string; projects: PlanProject[] };
export type Plan = { outcomes: PlanOutcome[]; lifeAdmin: PlanProject[] };

export class PlanError extends Error {}

export function cleanWhy(raw: string): string {
  return raw.trim().slice(0, 2000);
}

function requireTitle(raw: string): string {
  const title = cleanTitle(raw);
  if (!title) throw new PlanError("Give it a title.");
  return title;
}

export async function getPlan(ownerId: string): Promise<Plan> {
  const db = await getDb();
  const [outcomes, projects] = await Promise.all([
    db
      .select()
      .from(outcome)
      .where(and(eq(outcome.ownerId, ownerId), eq(outcome.status, "active")))
      .orderBy(asc(outcome.createdAt)),
    db
      .select()
      .from(project)
      .where(and(eq(project.ownerId, ownerId), eq(project.status, "active")))
      .orderBy(asc(project.createdAt)),
  ]);
  const toPlanProject = (p: (typeof projects)[number]): PlanProject => ({
    id: p.id,
    title: p.title,
    why: p.why,
    home: p.outcomeId ? { kind: "outcome", outcomeId: p.outcomeId } : { kind: "life-admin" },
  });
  return {
    outcomes: outcomes.map((o) => ({
      id: o.id,
      title: o.title,
      why: o.why,
      projects: projects.filter((p) => p.outcomeId === o.id).map(toPlanProject),
    })),
    lifeAdmin: projects.filter((p) => p.lifeAdmin).map(toPlanProject),
  };
}

export async function createOutcome(
  ownerId: string,
  input: { title: string; why: string },
  createdAt = new Date(),
): Promise<string> {
  const db = await getDb();
  const id = randomUUID();
  await db.insert(outcome).values({
    id,
    ownerId,
    title: requireTitle(input.title),
    why: cleanWhy(input.why),
    createdAt,
    updatedAt: createdAt,
  });
  return id;
}

export async function updateOutcome(ownerId: string, id: string, input: { title: string; why: string }) {
  const db = await getDb();
  await db
    .update(outcome)
    .set({ title: requireTitle(input.title), why: cleanWhy(input.why), updatedAt: new Date() })
    .where(and(eq(outcome.id, id), eq(outcome.ownerId, ownerId)));
}

async function resolveHome(ownerId: string, home: ProjectHome) {
  if (home.kind === "life-admin") return { outcomeId: null, lifeAdmin: true };
  const db = await getDb();
  const [found] = await db
    .select({ id: outcome.id })
    .from(outcome)
    .where(and(eq(outcome.id, home.outcomeId), eq(outcome.ownerId, ownerId)));
  if (!found) throw new PlanError("That Outcome doesn't exist any more.");
  return { outcomeId: found.id, lifeAdmin: false };
}

export async function createProject(
  ownerId: string,
  input: { title: string; why: string; home: ProjectHome },
  createdAt = new Date(),
): Promise<string> {
  const db = await getDb();
  const id = randomUUID();
  await db.insert(project).values({
    id,
    ownerId,
    title: requireTitle(input.title),
    why: cleanWhy(input.why),
    ...(await resolveHome(ownerId, input.home)),
    createdAt,
    updatedAt: createdAt,
  });
  return id;
}

export async function updateProject(ownerId: string, id: string, input: { title: string; why: string }) {
  const db = await getDb();
  await db
    .update(project)
    .set({ title: requireTitle(input.title), why: cleanWhy(input.why), updatedAt: new Date() })
    .where(and(eq(project.id, id), eq(project.ownerId, ownerId)));
}

export async function moveProject(ownerId: string, id: string, home: ProjectHome) {
  const db = await getDb();
  await db
    .update(project)
    .set({ ...(await resolveHome(ownerId, home)), updatedAt: new Date() })
    .where(and(eq(project.id, id), eq(project.ownerId, ownerId)));
}

export function parseHome(value: string): ProjectHome {
  if (value === "life-admin") return { kind: "life-admin" };
  if (value.startsWith("outcome:")) return { kind: "outcome", outcomeId: value.slice("outcome:".length) };
  throw new PlanError("Choose an Outcome or Life admin.");
}

export function homeValue(home: ProjectHome): string {
  return home.kind === "life-admin" ? "life-admin" : `outcome:${home.outcomeId}`;
}
