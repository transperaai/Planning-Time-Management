import "server-only";
import { eq } from "drizzle-orm";
import { DEFAULT_BOUNDARIES, boundaryProblems, type BoundariesTemplate, type IsoWeekday } from "@/planning-engine";
import { getDb, schema } from "./db";

const { boundaries } = schema;

/** The owner's Boundaries template, prefilled with the defaults the first time it's asked for. */
export async function getBoundaries(ownerId: string): Promise<BoundariesTemplate> {
  const db = await getDb();
  const [row] = await db.select().from(boundaries).where(eq(boundaries.ownerId, ownerId));
  if (!row) {
    await db.insert(boundaries).values({ ownerId, ...DEFAULT_BOUNDARIES }).onConflictDoNothing();
    return { ...DEFAULT_BOUNDARIES, workDays: [...DEFAULT_BOUNDARIES.workDays] };
  }
  return {
    timeZone: row.timeZone,
    wake: row.wake,
    workStart: row.workStart,
    workEnd: row.workEnd,
    screensOff: row.screensOff,
    sleep: row.sleep,
    workDays: [...row.workDays].sort() as IsoWeekday[],
  };
}

/** Saves the template if it's a valid shape; otherwise returns the problems in plain words. */
export async function saveBoundaries(ownerId: string, template: BoundariesTemplate): Promise<string[]> {
  const problems = boundaryProblems(template);
  if (problems.length) return problems;
  const db = await getDb();
  const values = { ...template, workDays: [...new Set(template.workDays)].sort(), updatedAt: new Date() };
  await db
    .insert(boundaries)
    .values({ ownerId, ...values })
    .onConflictDoUpdate({ target: boundaries.ownerId, set: values });
  return [];
}
