import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const { getDb } = await import("./db");
const { addToInbox } = await import("./inbox");
const { createProject } = await import("./plan");
const { saveTask, markDone } = await import("./tasks");
const { placeTask } = await import("./schedule");
const { markReady } = await import("./gate");
const { addProtectedBlock } = await import("./protected");
const { getWeeklyReview } = await import("./review");

const at = (local: string) => new Date(`${local}+11:00`);
let n = 0;
function newWorkspace() {
  const id = `review-test-${++n}`;
  return { ownerId: `demo:${id}`, demo: true, viewer: { user: null, demo: { workspaceId: id } } };
}
type Ws = ReturnType<typeof newWorkspace>;

async function readyTask(ws: Ws, title: string, minutes: number) {
  const projectId = await createProject(ws.ownerId, { title: `${title} project`, why: "", home: { kind: "life-admin" } });
  const { id } = await addToInbox(ws.ownerId, title);
  const input = { title, why: "", projectId, estimateMinutes: minutes, dueDate: null, dueKind: "soft" as const, steps: [] };
  await saveTask(ws.ownerId, id, input, "ready");
  return id;
}

describe("Weekly review", () => {
  beforeAll(async () => {
    await getDb();
    vi.useFakeTimers({ toFake: ["Date"] });
  });
  afterAll(() => vi.useRealTimers());

  it("shows estimates vs actuals, Overrides, what gave way and minimums for the week", async () => {
    vi.setSystemTime(at("2026-12-14T08:00:00"));
    const ws = newWorkspace();

    // Two Tasks done: 60m → 100m and 30m → 44m. 144 / 90 = 1.6×.
    const outreach = await readyTask(ws, "Outreach email", 60);
    const invoice = await readyTask(ws, "Fix invoice", 30);
    const notDone = await readyTask(ws, "Never finished", 30);
    expect(await placeTask(ws, { taskId: outreach, start: at("2026-12-16T10:00:00") })).toEqual({ ok: true });
    expect(await placeTask(ws, { taskId: invoice, start: at("2026-12-19T10:00:00"), overrideReason: "client panic" })).toEqual({ ok: true });
    expect(await placeTask(ws, { taskId: notDone, start: at("2026-12-17T10:00:00") })).toEqual({ ok: true });

    // A capacity decision: Monday is full, so a soft date gets pushed.
    const newsletter = await readyTask(ws, "Newsletter redesign", 180);
    const projectId = await createProject(ws.ownerId, { title: "Hero project", why: "", home: { kind: "life-admin" } });
    await saveTask(ws.ownerId, newsletter, { title: "Newsletter redesign", why: "", projectId, estimateMinutes: 180, dueDate: "2026-12-14", dueKind: "soft", steps: [] }, "ready");
    const { id: hero } = await addToInbox(ws.ownerId, "Landing page hero");
    const heroInput = { title: "Landing page hero", why: "", projectId, estimateMinutes: 60, dueDate: "2026-12-14", dueKind: "soft" as const, steps: [] };
    expect(await markReady(ws, hero, heroInput)).toMatchObject({ ok: false });
    expect(await markReady(ws, hero, heroInput, { kind: "push", dueDate: "2026-12-15" })).toMatchObject({ ok: true });

    // Play: 1 block of 90m (target 180, missed). Faith: 2 × 45m (target 90, met).
    await addProtectedBlock(ws, "play", at("2026-12-19T14:00:00"));
    await addProtectedBlock(ws, "faith", at("2026-12-15T21:00:00"));
    await addProtectedBlock(ws, "faith", at("2026-12-17T21:00:00"));

    vi.setSystemTime(at("2026-12-16T12:00:00"));
    await markDone(ws.ownerId, outreach, 100);
    vi.setSystemTime(at("2026-12-19T12:00:00"));
    await markDone(ws.ownerId, invoice, 44);

    const review = await getWeeklyReview(ws.ownerId, at("2026-12-18T09:00:00"));
    expect(review.week).toEqual({ start: at("2026-12-14T00:00:00"), end: at("2026-12-21T00:00:00") });
    expect(review.estimates).toMatchObject({ ratio: 1.6, estimateMinutes: 90, actualMinutes: 144 });
    expect(review.estimates.rows.map((r) => [r.title, r.differenceMinutes])).toEqual([
      ["Outreach email", 40],
      ["Fix invoice", 14],
    ]);
    expect(review.overrides).toEqual([
      expect.objectContaining({ title: "Fix invoice", kind: "weekend", reason: "client panic", resourcingSignal: true }),
    ]);
    expect(review.decisions).toEqual([expect.objectContaining({ kind: "push", taskTitle: "Landing page hero" })]);
    expect(review.minimums).toMatchObject({ play: { minutes: 90, met: false }, faith: { minutes: 90, met: true }, allMet: false });
  });

  it("a past week can be looked at, and an empty week is just empty", async () => {
    vi.setSystemTime(at("2026-12-14T08:00:00"));
    const ws = newWorkspace();
    const id = await readyTask(ws, "Outreach email", 60);
    expect(await placeTask(ws, { taskId: id, start: at("2026-12-16T10:00:00") })).toEqual({ ok: true });
    vi.setSystemTime(at("2026-12-16T12:00:00"));
    await markDone(ws.ownerId, id, 60);

    const lastWeek = await getWeeklyReview(ws.ownerId, at("2026-12-09T09:00:00"));
    expect(lastWeek.week.start).toEqual(at("2026-12-07T00:00:00"));
    expect(lastWeek).toMatchObject({ estimates: { rows: [], ratio: null }, overrides: [], decisions: [] });

    const thisWeek = await getWeeklyReview(ws.ownerId, at("2026-12-16T09:00:00"));
    expect(thisWeek.estimates).toMatchObject({ ratio: 1, rows: [expect.objectContaining({ title: "Outreach email", differenceMinutes: 0 })] });
  });
});
