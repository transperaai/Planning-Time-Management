import "server-only";
import { and, eq } from "drizzle-orm";
import { calendarGatewayFor, fakeCalendarState, type CalendarGateway } from "@/calendar-gateway";
import { demoCalendarEvents } from "@/demo/seed";
import { getAuth } from "./auth";
import { getDb, schema } from "./db";
import type { Workspace } from "./workspace";

const DEMO_PLANNED_CALENDAR = "fake-planned";

export async function plannedCalendarIdFor(ownerId: string): Promise<string | null> {
  const db = await getDb();
  const [row] = await db
    .select({ id: schema.calendarSettings.plannedCalendarId })
    .from(schema.calendarSettings)
    .where(eq(schema.calendarSettings.ownerId, ownerId));
  return row?.id ?? null;
}

export async function rememberPlannedCalendar(ownerId: string, calendarId: string): Promise<void> {
  const db = await getDb();
  await db
    .insert(schema.calendarSettings)
    .values({ ownerId, plannedCalendarId: calendarId })
    .onConflictDoUpdate({
      target: schema.calendarSettings.ownerId,
      set: { plannedCalendarId: calendarId, updatedAt: new Date() },
    });
}

/**
 * The calendar gateway for this workspace. Demo mode always gets the fake,
 * seeded with a pretend week and the demo's own Planned blocks; only a real
 * signed-in user reaches Google.
 */
export async function calendarFor(workspace: Workspace, weekOf: Date): Promise<CalendarGateway> {
  if (workspace.demo || !workspace.viewer.user) {
    const db = await getDb();
    const blocks = await db
      .select()
      .from(schema.scheduledBlock)
      .innerJoin(schema.task, eq(schema.task.id, schema.scheduledBlock.taskId))
      .where(eq(schema.scheduledBlock.ownerId, workspace.ownerId));
    const state = fakeCalendarState(
      demoCalendarEvents(weekOf),
      blocks.map((b) => [
        b.scheduled_block.calendarEventId,
        { title: b.task.title, start: b.scheduled_block.start, end: b.scheduled_block.end, timeZone: "Australia/Melbourne" },
      ]),
    );
    state.plannedCalendarId = DEMO_PLANNED_CALENDAR;
    return calendarGatewayFor({ demo: true, fake: state });
  }

  const userId = workspace.viewer.user.id;
  return calendarGatewayFor({
    demo: false,
    plannedCalendarId: await plannedCalendarIdFor(workspace.ownerId),
    getGoogleAccessToken: async () => {
      const db = await getDb();
      const [account] = await db
        .select({ id: schema.account.id })
        .from(schema.account)
        .where(and(eq(schema.account.userId, userId), eq(schema.account.providerId, "google")));
      if (!account) throw new Error("No Google account is connected.");
      const auth = await getAuth();
      // Refreshes with the stored refresh token when the access token has expired.
      const { accessToken } = await auth.api.getAccessToken({ body: { accountId: account.id, userId } });
      return accessToken;
    },
  });
}
