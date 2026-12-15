import "server-only";
import { eq } from "drizzle-orm";
import { capacityProblems, DEFAULT_CAPACITY, type CapacitySettings } from "@/planning-engine";
import { getDb, schema } from "./db";

const { capacitySettings } = schema;

export async function getCapacitySettings(ownerId: string): Promise<CapacitySettings> {
  const db = await getDb();
  const [row] = await db.select().from(capacitySettings).where(eq(capacitySettings.ownerId, ownerId));
  if (!row) return { ...DEFAULT_CAPACITY };
  return { bufferPercent: row.bufferPercent, focusMinutesPerDay: row.focusMinutesPerDay, weeklyBufferPercent: row.weeklyBufferPercent };
}

export async function saveCapacitySettings(ownerId: string, settings: CapacitySettings): Promise<string[]> {
  const problems = capacityProblems(settings);
  if (problems.length) return problems;
  const db = await getDb();
  const values = { ...settings, updatedAt: new Date() };
  await db.insert(capacitySettings).values({ ownerId, ...values }).onConflictDoUpdate({ target: capacitySettings.ownerId, set: values });
  return [];
}
