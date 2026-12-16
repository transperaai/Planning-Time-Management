import "server-only";
import { and, desc, eq, gt, isNotNull } from "drizzle-orm";
import { bufferSuggestion, DEFAULT_CAPACITY, type BufferSuggestion } from "@/planning-engine";
import { getDb, schema } from "./db";

const { capacitySettings, task } = schema;
/** Recent history only: how long things take changes. */
const SAMPLE_LIMIT = 50;

export async function getBufferSuggestion(ownerId: string): Promise<BufferSuggestion> {
  const db = await getDb();
  const [settings, samples] = await Promise.all([
    db.select().from(capacitySettings).where(eq(capacitySettings.ownerId, ownerId)),
    db
      .select({ estimateMinutes: task.estimateMinutes, actualMinutes: task.actualMinutes })
      .from(task)
      .where(and(eq(task.ownerId, ownerId), eq(task.status, "done"), gt(task.estimateMinutes, 0), isNotNull(task.actualMinutes)))
      .orderBy(desc(task.doneAt))
      .limit(SAMPLE_LIMIT),
  ]);
  const row = settings[0];
  return bufferSuggestion(
    samples.map((s) => ({ estimateMinutes: s.estimateMinutes!, actualMinutes: s.actualMinutes! })),
    row?.bufferPercent ?? DEFAULT_CAPACITY.bufferPercent,
    row?.bufferSuggestionIgnored ?? null,
  );
}

async function upsert(ownerId: string, values: Partial<typeof capacitySettings.$inferInsert>) {
  const db = await getDb();
  const set = { ...values, updatedAt: new Date() };
  await db.insert(capacitySettings).values({ ownerId, ...set }).onConflictDoUpdate({ target: capacitySettings.ownerId, set });
}

/** Takes the suggestion. Blocks already booked keep their length; new ones use the new Buffer. */
export async function acceptBufferSuggestion(ownerId: string): Promise<{ ok: boolean }> {
  const s = await getBufferSuggestion(ownerId);
  if (s.kind !== "suggest") return { ok: false };
  await upsert(ownerId, { bufferPercent: s.suggestedPercent, bufferSuggestionIgnored: null });
  return { ok: true };
}

export async function ignoreBufferSuggestion(ownerId: string): Promise<void> {
  const s = await getBufferSuggestion(ownerId);
  if (s.kind === "suggest") await upsert(ownerId, { bufferSuggestionIgnored: s.suggestedPercent });
}
