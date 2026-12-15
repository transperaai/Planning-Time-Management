import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const { getDb, schema } = await import("./db");
const { addToInbox } = await import("./inbox");
const { createProject } = await import("./plan");
const { saveTask, markDone, reopenTask, getTask } = await import("./tasks");
const { placeTask, listScheduledBlocks } = await import("./schedule");
const { calendarFor } = await import("./calendar");
const { syncPlanned, listSyncNotices } = await import("./sync");
type DemoGateway = import("./calendar").DemoCalendarGateway;

const at = (local: string) => new Date(`${local}+11:00`);
let n = 0;
function newWorkspace() {
  const id = `done-test-${++n}`;
  return { ownerId: `demo:${id}`, demo: true, viewer: { user: null, demo: { workspaceId: id } } };
}
type Ws = ReturnType<typeof newWorkspace>;
const week = { start: at("2026-12-14T00:00:00"), end: at("2026-12-21T00:00:00") };

async function scheduled(ws: Ws, title: string, minutes = 60) {
  const projectId = await createProject(ws.ownerId, { title: "P", why: "", home: { kind: "life-admin" } });
  const { id } = await addToInbox(ws.ownerId, title);
  await saveTask(ws.ownerId, id, { title, why: "", projectId, estimateMinutes: minutes, dueDate: null, dueKind: "soft", steps: [] }, "ready");
  expect(await placeTask(ws, { taskId: id, start: at("2026-12-16T10:00:00") })).toEqual({ ok: true });
  return id;
}

describe("marking done with actual time", () => {
  beforeAll(async () => {
    await getDb();
  });

  it("stores the actual, keeps the block as a record, and can be undone", async () => {
    const ws = newWorkspace();
    const id = await scheduled(ws, "Outreach email");
    await markDone(ws.ownerId, id, 100);
    expect(await getTask(ws.ownerId, id)).toMatchObject({ status: "done", estimateMinutes: 60, actualMinutes: 100 });
    expect(await listScheduledBlocks(ws.ownerId, week)).toEqual([expect.objectContaining({ taskId: id, done: true, actualMinutes: 100 })]);

    // Done blocks can't be dragged around.
    expect(await placeTask(ws, { taskId: id, start: at("2026-12-17T10:00:00") })).toMatchObject({ ok: false });

    await reopenTask(ws.ownerId, id);
    expect(await getTask(ws.ownerId, id)).toMatchObject({ status: "scheduled", actualMinutes: null });
  });

  it("skipping the actual is fine; nonsense isn't", async () => {
    const ws = newWorkspace();
    const id = await scheduled(ws, "Invoice");
    await expect(markDone(ws.ownerId, id, 0)).rejects.toThrow(/length of time/);
    await expect(markDone(ws.ownerId, id, 25 * 60)).rejects.toThrow(/length of time/);
    await markDone(ws.ownerId, id, null);
    expect(await getTask(ws.ownerId, id)).toMatchObject({ status: "done", actualMinutes: null });
    const db = await getDb();
    const [row] = await db.select().from(schema.task).where(eq(schema.task.id, id));
    expect(row.doneAt).toBeInstanceOf(Date);
  });

  it("deleting a done block in Google just drops the record, quietly", async () => {
    const ws = newWorkspace();
    const id = await scheduled(ws, "Proposal");
    await syncPlanned(ws);
    await markDone(ws.ownerId, id, 50);
    const db = await getDb();
    const [block] = await db.select().from(schema.scheduledBlock).where(eq(schema.scheduledBlock.taskId, id));
    const g = (await calendarFor(ws, week.start)) as DemoGateway;
    g.externalDelete(block.calendarEventId);
    await g.save();
    await syncPlanned(ws);
    expect(await getTask(ws.ownerId, id)).toMatchObject({ status: "done", actualMinutes: 50 });
    expect(await listSyncNotices(ws.ownerId)).toEqual([]);
  });
});
