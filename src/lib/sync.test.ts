import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

// Next's request APIs aren't available here; these tests pass the workspace in directly.
vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const { getDb, schema } = await import("./db");
const { addToInbox } = await import("./inbox");
const { createProject } = await import("./plan");
const { saveTask } = await import("./tasks");
const { placeTask, unscheduleTask } = await import("./schedule");
const { calendarFor, DemoCalendarGateway } = await import("./calendar");
const { syncPlanned, listSyncNotices, explainSyncNotice, dismissSyncNotice } = await import("./sync");

const at = (local: string) => new Date(`${local}+11:00`);
let n = 0;

/** A fresh workspace per test, so they can't see each other's calendars. */
function newWorkspace() {
  const id = `sync-test-${++n}`;
  return { ownerId: `demo:${id}`, demo: true, viewer: { user: null, demo: { workspaceId: id } } };
}
type Ws = ReturnType<typeof newWorkspace>;

async function scheduled(ws: Ws, title: string, minutes: number, start: Date) {
  const projectId = await createProject(ws.ownerId, { title: `${title} project`, why: "", home: { kind: "life-admin" } });
  const { id } = await addToInbox(ws.ownerId, title);
  await saveTask(ws.ownerId, id, { title, why: "", projectId, estimateMinutes: minutes, dueDate: null, dueKind: "soft", steps: [] }, "ready");
  expect(await placeTask(ws, { taskId: id, start })).toEqual({ ok: true });
  const db = await getDb();
  const [block] = await db.select().from(schema.scheduledBlock).where(eq(schema.scheduledBlock.taskId, id));
  return { taskId: id, eventId: block.calendarEventId };
}

/** The pretend Google, as the person would change it. */
async function google(ws: Ws) {
  const gateway = await calendarFor(ws, new Date());
  if (!(gateway instanceof DemoCalendarGateway)) throw new Error("expected the demo calendar");
  return gateway;
}

async function blockOf(taskId: string) {
  const db = await getDb();
  const [block] = await db.select().from(schema.scheduledBlock).where(eq(schema.scheduledBlock.taskId, taskId));
  return block;
}

async function statusOf(taskId: string) {
  const db = await getDb();
  const [task] = await db.select().from(schema.task).where(eq(schema.task.id, taskId));
  return task.status;
}

describe("two-way sync with the Planned calendar", () => {
  beforeAll(async () => {
    await getDb();
  });

  it("the app's own changes come back as no-ops", async () => {
    const ws = newWorkspace();
    const { taskId } = await scheduled(ws, "Email Sarah", 45, at("2026-12-17T14:00:00"));
    await syncPlanned(ws);
    await placeTask(ws, { taskId, start: at("2026-12-17T15:00:00") });
    expect(await syncPlanned(ws)).toEqual({ moved: 0, removed: 0, intoWalls: 0 });
    expect(await listSyncNotices(ws.ownerId)).toEqual([]);
  });

  it("a move in Google updates the Task's slot", async () => {
    const ws = newWorkspace();
    const { taskId, eventId } = await scheduled(ws, "Draft copy", 60, at("2026-12-16T10:00:00"));
    await syncPlanned(ws);

    const g = await google(ws);
    g.externalMove(eventId, at("2026-12-17T13:00:00"), at("2026-12-17T14:00:00"));
    await g.save();

    expect(await syncPlanned(ws)).toEqual({ moved: 1, removed: 0, intoWalls: 0 });
    const block = await blockOf(taskId);
    expect(block.start).toEqual(at("2026-12-17T13:00:00"));
    expect(block.end).toEqual(at("2026-12-17T14:00:00"));
    expect(await statusOf(taskId)).toBe("scheduled");
    expect(await listSyncNotices(ws.ownerId)).toEqual([]);
  });

  it("a delete in Google sends the Task back to Ready with a notice", async () => {
    const ws = newWorkspace();
    const { taskId, eventId } = await scheduled(ws, "Book car service", 30, at("2026-12-16T11:00:00"));
    await syncPlanned(ws);

    const g = await google(ws);
    g.externalDelete(eventId);
    await g.save();

    expect(await syncPlanned(ws)).toEqual({ moved: 0, removed: 1, intoWalls: 0 });
    expect(await blockOf(taskId)).toBeUndefined();
    expect(await statusOf(taskId)).toBe("ready");
    const [notice] = await listSyncNotices(ws.ownerId);
    expect(notice).toMatchObject({ kind: "removed", taskTitle: "Book car service" });

    await dismissSyncNotice(ws.ownerId, notice.id);
    expect(await listSyncNotices(ws.ownerId)).toEqual([]);
  });

  it("a move into a Wall asks for a reason, and the answer becomes an Override", async () => {
    const ws = newWorkspace();
    const { taskId, eventId } = await scheduled(ws, "Fix invoice", 30, at("2026-12-18T10:00:00"));
    await syncPlanned(ws);

    const g = await google(ws);
    g.externalMove(eventId, at("2026-12-19T10:00:00"), at("2026-12-19T10:30:00")); // Saturday
    await g.save();

    expect(await syncPlanned(ws)).toEqual({ moved: 1, removed: 0, intoWalls: 1 });
    const [notice] = await listSyncNotices(ws.ownerId);
    expect(notice).toMatchObject({ kind: "moved-into-wall", taskTitle: "Fix invoice", wallLabel: "Weekends are for rest" });

    expect(await explainSyncNotice(ws.ownerId, notice.id, "  ")).toMatchObject({ ok: false });
    expect(await explainSyncNotice(ws.ownerId, notice.id, "Client deadline")).toEqual({ ok: true });
    expect(await listSyncNotices(ws.ownerId)).toEqual([]);
    const db = await getDb();
    const overrides = await db.select().from(schema.override).where(eq(schema.override.taskId, taskId));
    expect(overrides).toHaveLength(1);
    expect(overrides[0]).toMatchObject({ kind: "weekend", reason: "Client deadline", start: at("2026-12-19T10:00:00") });
  });

  it("moving the block out of the Wall in the app drops the question", async () => {
    const ws = newWorkspace();
    const { taskId, eventId } = await scheduled(ws, "Renew passport", 30, at("2026-12-18T10:00:00"));
    await syncPlanned(ws);
    const g = await google(ws);
    g.externalMove(eventId, at("2026-12-18T21:00:00"), at("2026-12-18T21:30:00")); // after work hours
    await g.save();
    await syncPlanned(ws);
    expect(await listSyncNotices(ws.ownerId)).toHaveLength(1);

    await placeTask(ws, { taskId, start: at("2026-12-17T10:00:00") });
    expect(await listSyncNotices(ws.ownerId)).toEqual([]);
  });

  it("never imports events the app didn't create", async () => {
    const ws = newWorkspace();
    await scheduled(ws, "List leads", 60, at("2026-12-16T13:00:00"));
    const g = await google(ws);
    // Something the person added to the Planned calendar by hand.
    await g.createPlannedEvent("fake-planned", {
      title: "Coffee",
      start: at("2026-12-16T15:00:00"),
      end: at("2026-12-16T16:00:00"),
      timeZone: "Australia/Melbourne",
    });
    expect(await syncPlanned(ws)).toEqual({ moved: 0, removed: 0, intoWalls: 0 });
    const db = await getDb();
    const blocks = await db.select().from(schema.scheduledBlock).where(eq(schema.scheduledBlock.ownerId, ws.ownerId));
    expect(blocks).toHaveLength(1);
    // And never changed it.
    expect((await google(ws)).state.planned.size).toBe(2);
  });

  it("recovers from an expired sync token by comparing everything", async () => {
    const ws = newWorkspace();
    const a = await scheduled(ws, "Task A", 30, at("2026-12-16T13:00:00"));
    const b = await scheduled(ws, "Task B", 30, at("2026-12-16T10:00:00"));
    await syncPlanned(ws);

    const g = await google(ws);
    g.externalDelete(a.eventId);
    g.externalMove(b.eventId, at("2026-12-17T11:00:00"), at("2026-12-17T11:30:00"));
    g.expireSyncTokens();
    await g.save();

    expect(await syncPlanned(ws)).toEqual({ moved: 1, removed: 1, intoWalls: 0 });
    expect(await statusOf(a.taskId)).toBe("ready");
    expect((await blockOf(b.taskId)).start).toEqual(at("2026-12-17T11:00:00"));
    // The fresh token works from here on.
    expect(await syncPlanned(ws)).toEqual({ moved: 0, removed: 0, intoWalls: 0 });
  });

  it("unscheduling in the app isn't reported as a removal from Google", async () => {
    const ws = newWorkspace();
    const { taskId } = await scheduled(ws, "Read chapter", 30, at("2026-12-16T13:00:00"));
    await syncPlanned(ws);
    await unscheduleTask(ws, taskId);
    expect(await syncPlanned(ws)).toEqual({ moved: 0, removed: 0, intoWalls: 0 });
    expect(await listSyncNotices(ws.ownerId)).toEqual([]);
  });
});
