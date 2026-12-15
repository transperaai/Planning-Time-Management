import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Next's request APIs aren't available here; these tests pass the workspace in directly.
vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const { getDb, schema } = await import("./db");
const { addToInbox } = await import("./inbox");
const { createProject } = await import("./plan");
const { saveTask } = await import("./tasks");
const { markReady, listCapacityDecisions } = await import("./gate");

let n = 0;
function newWorkspace() {
  const id = `gate-test-${++n}`;
  return { ownerId: `demo:${id}`, demo: true, viewer: { user: null, demo: { workspaceId: id } } };
}
type Ws = ReturnType<typeof newWorkspace>;

// Monday 14 Dec 2026, 8am in Melbourne. With the demo week's meetings, every work day
// has 5h Focus × 0.9 (weekly buffer) = 4h 30m plannable.
const NOW = new Date("2026-12-14T08:00:00+11:00");

async function draft(ws: Ws, title: string, estimateMinutes: number, dueDate: string | null, dueKind: "hard" | "soft" = "soft") {
  const projectId = await createProject(ws.ownerId, { title: `${title} project`, why: "", home: { kind: "life-admin" } });
  const { id } = await addToInbox(ws.ownerId, title);
  const input = { title, why: "", projectId, estimateMinutes, dueDate, dueKind, steps: [] };
  return { id, input };
}

async function ready(ws: Ws, title: string, estimateMinutes: number, dueDate: string) {
  const t = await draft(ws, title, estimateMinutes, dueDate);
  await saveTask(ws.ownerId, t.id, t.input, "ready");
  return t.id;
}

async function statusOf(id: string) {
  const db = await getDb();
  const [row] = await db.select().from(schema.task).where(eq(schema.task.id, id));
  return row;
}

describe("Capacity gate when marking Ready", () => {
  beforeAll(async () => {
    await getDb();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });
  afterAll(() => vi.useRealTimers());

  it("no due date: Ready with no gate", async () => {
    const ws = newWorkspace();
    const t = await draft(ws, "Someday-ish", 60, null);
    expect(await markReady(ws, t.id, t.input)).toEqual({ ok: true, gate: null });
  });

  it("fits: accepted straight away, with the numbers", async () => {
    const ws = newWorkspace();
    const t = await draft(ws, "Email Sarah", 60, "2026-12-14");
    const result = await markReady(ws, t.id, t.input);
    expect(result).toMatchObject({ ok: true, gate: { fits: true, needMinutes: 90, freeMinutes: 270 } });
    expect((await statusOf(t.id)).status).toBe("ready");
  });

  it("doesn't fit: nothing is saved until a choice is made; pushing a soft date works", async () => {
    const ws = newWorkspace();
    const newsletter = await ready(ws, "Newsletter redesign", 180, "2026-12-14"); // 4h 30m with buffer
    const t = await draft(ws, "Landing page hero", 60, "2026-12-14");

    const refused = await markReady(ws, t.id, t.input);
    expect(refused).toMatchObject({ ok: false, gate: { fits: false, needMinutes: 90, freeMinutes: 0, hard: false, pushTo: "2026-12-15" } });
    if (refused.ok || !("gate" in refused)) throw new Error("expected a gate");
    expect(refused.gate.dropCandidates.map((c) => c.id)).toEqual([newsletter]);
    expect((await statusOf(t.id)).status).toBe("inbox");

    expect(await markReady(ws, t.id, t.input, { kind: "push", dueDate: "2026-12-14" })).toMatchObject({ ok: false });
    expect(await markReady(ws, t.id, t.input, { kind: "push", dueDate: "2026-12-15" })).toMatchObject({ ok: true });
    expect(await statusOf(t.id)).toMatchObject({ status: "ready", dueDate: "2026-12-15" });
    const [decision] = await listCapacityDecisions(ws.ownerId);
    expect(decision).toMatchObject({ kind: "push", taskTitle: "Landing page hero", needMinutes: 90, freeMinutes: 0, detail: "Pushed the due date from Mon 14 Dec to Tue 15 Dec" });
  });

  it("hard dates can't be pushed, but dropping something makes room", async () => {
    const ws = newWorkspace();
    const newsletter = await ready(ws, "Newsletter redesign", 180, "2026-12-14");
    const t = await draft(ws, "Client landing page", 60, "2026-12-14", "hard");

    const refused = await markReady(ws, t.id, t.input);
    expect(refused).toMatchObject({ ok: false, gate: { hard: true, pushTo: null } });
    expect(await markReady(ws, t.id, t.input, { kind: "push", dueDate: "2026-12-16" })).toMatchObject({
      ok: false,
      message: expect.stringContaining("hard date"),
    });

    expect(await markReady(ws, t.id, t.input, { kind: "drop", taskIds: [newsletter], to: "someday" })).toMatchObject({ ok: true });
    expect((await statusOf(newsletter)).status).toBe("someday");
    expect((await statusOf(t.id)).status).toBe("ready");
    const [decision] = await listCapacityDecisions(ws.ownerId);
    expect(decision).toMatchObject({ kind: "drop", detail: "Moved Newsletter redesign to Someday" });
  });

  it("dropping too little is refused, and nothing is dropped", async () => {
    const ws = newWorkspace();
    const small = await ready(ws, "Small thing", 30, "2026-12-14"); // 45m
    await ready(ws, "Big thing", 150, "2026-12-14"); // 3h 45m → 4h 30m promised
    const t = await draft(ws, "Urgent", 120, "2026-12-14", "hard"); // needs 3h
    expect(await markReady(ws, t.id, t.input, { kind: "drop", taskIds: [small], to: "dropped" })).toMatchObject({ ok: false, message: expect.stringContaining("still needs") });
    expect((await statusOf(small)).status).toBe("ready");
  });

  it("shrinking scope, with the rest sent to Someday", async () => {
    const ws = newWorkspace();
    await ready(ws, "Big thing", 150, "2026-12-14"); // 3h 45m, leaving 45m
    const t = await draft(ws, "Landing page", 60, "2026-12-14", "hard");
    expect(await markReady(ws, t.id, t.input, { kind: "shrink", estimateMinutes: 45 })).toMatchObject({ ok: false }); // 1h 10m with buffer
    expect(await markReady(ws, t.id, t.input, { kind: "shrink", estimateMinutes: 30, splitTitle: "Landing page: the rest" })).toMatchObject({ ok: true });
    expect(await statusOf(t.id)).toMatchObject({ status: "ready", estimateMinutes: 30 });

    const db = await getDb();
    const [rest] = await db.select().from(schema.task).where(and(eq(schema.task.ownerId, ws.ownerId), eq(schema.task.title, "Landing page: the rest")));
    expect(rest).toMatchObject({ status: "someday", estimateMinutes: 30, projectId: t.input.projectId });
    const [decision] = await listCapacityDecisions(ws.ownerId);
    expect(decision.detail).toBe('Shrank it from 1h to 30m, with "Landing page: the rest" (30m) to Someday');
  });
});
