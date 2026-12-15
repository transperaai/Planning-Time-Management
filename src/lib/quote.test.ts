import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const { getDb, schema } = await import("./db");
const { addToInbox } = await import("./inbox");
const { createProject } = await import("./plan");
const { saveTask } = await import("./tasks");
const { placeTask } = await import("./schedule");
const { quoteFor } = await import("./quote");

const ws = { ownerId: "demo:quote-test", demo: true, viewer: { user: null, demo: { workspaceId: "quote-test" } } };
// Monday 14 Dec 2026, 8am Melbourne. Each work day: 4h 30m plannable.
const NOW = new Date("2026-12-14T08:00:00+11:00");

async function counts() {
  const db = await getDb();
  const [tasks, blocks, cal] = await Promise.all([
    db.select().from(schema.task),
    db.select().from(schema.scheduledBlock),
    db.select().from(schema.demoCalendar),
  ]);
  return { tasks: tasks.length, blocks: blocks.length, cal: JSON.stringify(cal.map((c) => c.state)) };
}

describe("quoteFor", () => {
  beforeAll(async () => {
    await getDb();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });
  afterAll(() => vi.useRealTimers());

  it("counts committed work, and changes nothing", async () => {
    expect(await quoteFor(ws, 600, null, NOW)).toMatchObject({ found: true, date: "2026-12-17", needMinutes: 900 });

    // Promise a 3h Task (4h 30m with buffer) on Tuesday: the quote moves a day.
    const projectId = await createProject(ws.ownerId, { title: "Client work", why: "", home: { kind: "life-admin" } });
    const { id } = await addToInbox(ws.ownerId, "Client call prep");
    await saveTask(ws.ownerId, id, { title: "Client call prep", why: "", projectId, estimateMinutes: 180, dueDate: null, dueKind: "soft", steps: [] }, "ready");
    expect(await placeTask(ws, { taskId: id, start: new Date("2026-12-15T11:00:00+11:00") })).toEqual({ ok: true });

    const before = await counts();
    expect(await quoteFor(ws, 600, null, NOW)).toMatchObject({ found: true, date: "2026-12-18" });
    expect(await quoteFor(ws, 60, "2026-12-21", NOW)).toMatchObject({ found: true, date: "2026-12-21" });
    expect(await counts()).toEqual(before);
  });
});
