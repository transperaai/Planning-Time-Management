import "server-only";
import { and, eq } from "drizzle-orm";
import { DateTime } from "luxon";
import { getBoundaries } from "./boundaries";
import { calendarFor, DemoCalendarGateway } from "./calendar";
import { getDb, schema } from "./db";
import type { Workspace } from "./workspace";

export type PretendChange = "next-day" | "evening" | "delete";

/**
 * Demo only: changes the pretend Google calendar the way a person might in the
 * Google Calendar app, without telling the planner. The next page load syncs it.
 */
export async function pretendGoogleChange(workspace: Workspace, taskId: string, change: PretendChange): Promise<void> {
  if (!workspace.demo) throw new Error("Pretend Google changes are only for demo mode.");
  const db = await getDb();
  const [block] = await db
    .select()
    .from(schema.scheduledBlock)
    .where(and(eq(schema.scheduledBlock.taskId, taskId), eq(schema.scheduledBlock.ownerId, workspace.ownerId)));
  if (!block) return;
  const gateway = await calendarFor(workspace, block.start);
  if (!(gateway instanceof DemoCalendarGateway)) throw new Error("Demo mode must use the pretend calendar.");
  if (!gateway.state.planned.has(block.calendarEventId)) return;

  if (change === "delete") {
    gateway.externalDelete(block.calendarEventId);
  } else {
    const { timeZone } = await getBoundaries(workspace.ownerId);
    const length = block.end.getTime() - block.start.getTime();
    const from = DateTime.fromJSDate(block.start, { zone: timeZone });
    const start = change === "next-day" ? from.plus({ days: 1 }) : from.set({ hour: 20, minute: 0, second: 0, millisecond: 0 });
    gateway.externalMove(block.calendarEventId, start.toJSDate(), new Date(start.toMillis() + length));
  }
  await gateway.save();
}
