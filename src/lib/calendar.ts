import "server-only";
import { and, eq } from "drizzle-orm";
import {
  calendarGatewayFor,
  FakeCalendarGateway,
  fakeCalendarState,
  restoreFakeCalendar,
  storeFakeCalendar,
  type BusyBlock,
  type CalendarGateway,
  type FakeCalendarState,
  type PlannedEventInput,
  type StoredFakeCalendar,
  type TimeRange,
} from "@/calendar-gateway";
import { demoCalendarEvents } from "@/demo/seed";
import { planningWeekOf } from "@/planning-engine";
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
  const [row] = await db.select().from(schema.calendarSettings).where(eq(schema.calendarSettings.ownerId, ownerId));
  if (row?.plannedCalendarId === calendarId) return;
  // A different Planned calendar means the old sync token is meaningless.
  await db
    .insert(schema.calendarSettings)
    .values({ ownerId, plannedCalendarId: calendarId })
    .onConflictDoUpdate({
      target: schema.calendarSettings.ownerId,
      set: { plannedCalendarId: calendarId, plannedSyncToken: null, updatedAt: new Date() },
    });
}

export async function plannedSyncTokenFor(ownerId: string): Promise<string | null> {
  const db = await getDb();
  const [row] = await db
    .select({ token: schema.calendarSettings.plannedSyncToken })
    .from(schema.calendarSettings)
    .where(eq(schema.calendarSettings.ownerId, ownerId));
  return row?.token ?? null;
}

export async function rememberPlannedSyncToken(ownerId: string, token: string): Promise<void> {
  const db = await getDb();
  await db
    .insert(schema.calendarSettings)
    .values({ ownerId, plannedSyncToken: token })
    .onConflictDoUpdate({ target: schema.calendarSettings.ownerId, set: { plannedSyncToken: token, updatedAt: new Date() } });
}

/**
 * Demo mode's pretend Google: a fake that writes itself back to the database
 * after every change, so it behaves like a calendar that lives somewhere else.
 */
export class DemoCalendarGateway extends FakeCalendarGateway {
  constructor(
    state: FakeCalendarState,
    private readonly ownerId: string,
  ) {
    super(state);
  }

  async save(): Promise<void> {
    const db = await getDb();
    const state = storeFakeCalendar(this.state);
    await db
      .insert(schema.demoCalendar)
      .values({ ownerId: this.ownerId, state })
      .onConflictDoUpdate({ target: schema.demoCalendar.ownerId, set: { state, updatedAt: new Date() } });
  }

  override async createPlannedEvent(calendarId: string, event: PlannedEventInput): Promise<string> {
    const id = await super.createPlannedEvent(calendarId, event);
    await this.save();
    return id;
  }

  override async movePlannedEvent(calendarId: string, eventId: string, range: TimeRange & { timeZone: string }): Promise<void> {
    await super.movePlannedEvent(calendarId, eventId, range);
    await this.save();
  }

  override async deletePlannedEvent(calendarId: string, eventId: string): Promise<void> {
    await super.deletePlannedEvent(calendarId, eventId);
    await this.save();
  }
}

async function demoCalendarFor(ownerId: string, weekOf: Date): Promise<DemoCalendarGateway> {
  const db = await getDb();
  const busy = demoCalendarEvents(weekOf);
  const [stored] = await db.select().from(schema.demoCalendar).where(eq(schema.demoCalendar.ownerId, ownerId));
  let state: FakeCalendarState;
  if (stored) {
    state = restoreFakeCalendar(stored.state as StoredFakeCalendar, busy);
  } else {
    // First visit: the pretend Planned calendar holds exactly what the app has scheduled.
    const blocks = await db
      .select()
      .from(schema.scheduledBlock)
      .innerJoin(schema.task, eq(schema.task.id, schema.scheduledBlock.taskId))
      .where(eq(schema.scheduledBlock.ownerId, ownerId));
    const kept = await db.select().from(schema.protectedBlock).where(eq(schema.protectedBlock.ownerId, ownerId));
    state = fakeCalendarState(busy, [
      ...blocks.map((b): [string, PlannedEventInput] => [
        b.scheduled_block.calendarEventId,
        { title: b.task.title, start: b.scheduled_block.start, end: b.scheduled_block.end, timeZone: "Australia/Melbourne" },
      ]),
      ...kept.map((k): [string, PlannedEventInput] => [k.calendarEventId, { title: k.kind, start: k.start, end: k.end, timeZone: "Australia/Melbourne" }]),
    ]);
  }
  state.plannedCalendarId = DEMO_PLANNED_CALENDAR;
  return new DemoCalendarGateway(state, ownerId);
}

/**
 * The calendar gateway for this workspace. Demo mode always gets the fake
 * (a pretend week plus the demo's own Planned calendar); only a real
 * signed-in user reaches Google.
 */
export async function calendarFor(workspace: Workspace, weekOf: Date): Promise<CalendarGateway> {
  if (workspace.demo || !workspace.viewer.user) return demoCalendarFor(workspace.ownerId, weekOf);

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

/** Busy time across a span of weeks. Demo mode's pretend calendar is made one week at a time. */
export async function listBusyBetween(workspace: Workspace, range: { start: Date; end: Date }, timeZone: string): Promise<BusyBlock[]> {
  if (!workspace.demo && workspace.viewer.user) return (await calendarFor(workspace, range.start)).listBusy(range);
  const out: BusyBlock[] = [];
  for (let week = planningWeekOf(range.start, timeZone); week.start < range.end; week = planningWeekOf(week.end, timeZone)) {
    out.push(...(await (await calendarFor(workspace, week.start)).listBusy(week)));
  }
  return out.filter((e) => e.start < range.end && e.end > range.start);
}
