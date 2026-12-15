import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const { getDb, schema } = await import("./db");
const { addToInbox } = await import("./inbox");
const { createProject, getPlan } = await import("./plan");
const { saveTask, listTasks } = await import("./tasks");
const { placeTask } = await import("./schedule");
const s = await import("./someday");

let n = 0;
function newWorkspace() {
  const id = `someday-test-${++n}`;
  return { ownerId: `demo:${id}`, demo: true, viewer: { user: null, demo: { workspaceId: id } } };
}
type Ws = ReturnType<typeof newWorkspace>;
const soon = new Date(Date.now() + 3 * 24 * 3600_000);

async function outcomes(ws: Ws, ...titles: string[]) {
  const ids: string[] = [];
  for (const title of titles) {
    expect(await s.addOutcome(ws, { title, why: "" })).toEqual({ ok: true });
    ids.push((await getPlan(ws.ownerId)).outcomes.at(-1)!.id);
  }
  return ids;
}

async function scheduledTaskIn(ws: Ws, projectId: string, title: string) {
  const { id } = await addToInbox(ws.ownerId, title);
  await saveTask(ws.ownerId, id, { title, why: "", projectId, estimateMinutes: 30, dueDate: null, dueKind: "soft", steps: [] }, "ready");
  // Find a weekday work slot a few days out, avoiding Walls.
  for (let i = 0; i < 14; i++) {
    const start = new Date(soon.getTime() + i * 24 * 3600_000);
    start.setUTCHours(0, 0, 0, 0); // 11am in Melbourne (summer)
    if ((await placeTask(ws, { taskId: id, start })).ok) return id;
  }
  throw new Error("no slot");
}

async function statusOf(id: string) {
  const db = await getDb();
  return (await db.select().from(schema.task).where(eq(schema.task.id, id)))[0];
}

describe("Max active Outcomes and the Someday shelf", () => {
  beforeAll(async () => {
    await getDb();
  });

  it("a 4th Outcome needs one to step aside, or goes on Someday itself", async () => {
    const ws = newWorkspace();
    const [work] = await outcomes(ws, "Work", "Faith", "Health");

    const full = await s.addOutcome(ws, { title: "Podcast", why: "" });
    expect(full).toEqual({ ok: false, full: { cap: 3, active: [expect.objectContaining({ title: "Work" }), expect.objectContaining({ title: "Faith" }), expect.objectContaining({ title: "Health" })] } });
    expect((await getPlan(ws.ownerId)).outcomes).toHaveLength(3);

    expect(await s.addOutcome(ws, { title: "Podcast", why: "" }, { someday: true })).toEqual({ ok: true });
    expect((await s.getSomedayShelf(ws.ownerId)).outcomes.map((o) => o.title)).toEqual(["Podcast"]);

    expect(await s.addOutcome(ws, { title: "Book", why: "" }, { park: work })).toEqual({ ok: true });
    expect((await getPlan(ws.ownerId)).outcomes.map((o) => o.title)).toEqual(["Faith", "Health", "Book"]);
  });

  it("parking an Outcome parks its Projects and unschedules their future Tasks (still Ready)", async () => {
    const ws = newWorkspace();
    const [work] = await outcomes(ws, "Work");
    const pipeline = await createProject(ws.ownerId, { title: "Pipeline", why: "", home: { kind: "outcome", outcomeId: work } });
    const taskId = await scheduledTaskIn(ws, pipeline, "Call leads");

    expect(await s.previewParkOutcome(ws.ownerId, work)).toEqual({ projects: 1, scheduledTasks: 1 });
    await s.parkOutcome(ws, work);

    expect(await statusOf(taskId)).toMatchObject({ status: "ready" });
    const db = await getDb();
    expect(await db.select().from(schema.scheduledBlock).where(eq(schema.scheduledBlock.taskId, taskId))).toEqual([]);
    // Parked with its Project: not offered for scheduling.
    expect((await listTasks(ws.ownerId, ["ready"])).map((t) => t.id)).not.toContain(taskId);
    expect(await s.getSomedayShelf(ws.ownerId)).toMatchObject({ outcomes: [{ title: "Work", projects: ["Pipeline"] }], projects: [] });

    // A Project can't come back while its Outcome is parked.
    await expect(s.reactivateProject(ws.ownerId, pipeline)).rejects.toThrow(/Bring that Outcome back first/);
    expect(await s.reactivateOutcome(ws, work)).toEqual({ ok: true });
    expect((await getPlan(ws.ownerId)).outcomes[0].projects.map((p) => p.title)).toEqual(["Pipeline"]);
    expect((await listTasks(ws.ownerId, ["ready"])).map((t) => t.id)).toContain(taskId);
  });

  it("bringing an Outcome back is subject to the cap, which can be changed", async () => {
    const ws = newWorkspace();
    const [a] = await outcomes(ws, "A", "B");
    await s.parkOutcome(ws, a);
    await outcomes(ws, "C");
    expect(await s.saveOutcomeCap(ws.ownerId, 2)).toEqual([]);
    expect(await s.reactivateOutcome(ws, a)).toMatchObject({ ok: false, full: { cap: 2 } });
    expect(await s.saveOutcomeCap(ws.ownerId, 0)).toHaveLength(1);
    expect(await s.saveOutcomeCap(ws.ownerId, 4)).toEqual([]);
    expect(await s.reactivateOutcome(ws, a)).toEqual({ ok: true });
  });

  it("single Projects and Tasks park and come back too", async () => {
    const ws = newWorkspace();
    const admin = await createProject(ws.ownerId, { title: "Taxes", why: "", home: { kind: "life-admin" } });
    const taskId = await scheduledTaskIn(ws, admin, "Find receipts");
    await s.parkProject(ws, admin);
    expect(await s.getSomedayShelf(ws.ownerId)).toMatchObject({ projects: [{ title: "Taxes", home: "Life admin" }] });
    expect((await statusOf(taskId)).status).toBe("ready");
    await s.reactivateProject(ws.ownerId, admin);

    await placeTask(ws, { taskId, start: new Date(soon.setUTCHours(0, 0, 0, 0)) });
    await s.parkTask(ws, taskId);
    expect((await statusOf(taskId)).status).toBe("someday");
    expect((await s.getSomedayShelf(ws.ownerId)).tasks).toEqual([{ id: taskId, title: "Find receipts", project: "Taxes" }]);
    await s.reactivateTask(ws.ownerId, taskId);
    expect((await statusOf(taskId)).status).toBe("inbox");
  });
});
