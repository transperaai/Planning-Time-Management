import "server-only";
import { randomUUID } from "node:crypto";
import { and, count, desc, eq } from "drizzle-orm";
import { getDb, schema } from "./db";

const { task } = schema;

export const MAX_TITLE_LENGTH = 300;

export type InboxItem = { id: string; title: string; createdAt: Date; estimateMinutes: number | null };

export function cleanTitle(raw: string): string | null {
  const title = raw.replace(/\s+/g, " ").trim();
  if (!title) return null;
  return title.slice(0, MAX_TITLE_LENGTH);
}

export async function addToInbox(ownerId: string, title: string, createdAt = new Date()): Promise<InboxItem> {
  const db = await getDb();
  const item = { id: randomUUID(), ownerId, title, status: "inbox" as const, createdAt, updatedAt: createdAt };
  await db.insert(task).values(item);
  return { id: item.id, title, createdAt, estimateMinutes: null };
}

export async function listInbox(ownerId: string): Promise<InboxItem[]> {
  const db = await getDb();
  return db
    .select({ id: task.id, title: task.title, createdAt: task.createdAt, estimateMinutes: task.estimateMinutes })
    .from(task)
    .where(and(eq(task.ownerId, ownerId), eq(task.status, "inbox")))
    .orderBy(desc(task.createdAt));
}

export async function inboxCount(ownerId: string): Promise<number> {
  const db = await getDb();
  const [row] = await db
    .select({ n: count() })
    .from(task)
    .where(and(eq(task.ownerId, ownerId), eq(task.status, "inbox")));
  return row?.n ?? 0;
}

export async function deleteInboxItem(ownerId: string, id: string): Promise<void> {
  const db = await getDb();
  await db.delete(task).where(and(eq(task.id, id), eq(task.ownerId, ownerId), eq(task.status, "inbox")));
}
