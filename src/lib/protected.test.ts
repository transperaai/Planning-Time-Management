import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const { getDb, schema } = await import("./db");
const { addToInbox } = await import("./inbox");
const { createProject } = await import("./plan");
const { saveTask } = await import("./tasks");
const { placeTask } = await import("./schedule");
const { calendarFor } = await import("./calendar");
type DemoGateway = import("./calendar").DemoCalendarGateway;
const { syncPlanned, listSyncNotices } = await import("./sync");
const p = await import("./protected");

const at = (local: string) => new Date(`${local}+11:00`);
let n = 0;
function newWorkspace() {
  const id = `protected-test-${++n}`;
  return { ownerId: `demo:${id}`, demo: true, viewer: { user: null, demo: { workspaceId: id } } };
}
type Ws = ReturnType<typeof newWorkspace>;
const week = { start: at("2026-12-14T00:00:00"), end: at("2026-12-21T00:00:00") };

async function blocks(ws: Ws) {
  return p.listProtectedBlocks(ws.ownerId, { start: at("2026-12-01T00:00:00"), end: at("2027-01-31T00:00:00") });
}
async function overrides(ws: Ws) {
  const db = await getDb();
  return db.select().from(schema.override).where(eq(schema.override.ownerId, ws.ownerId));
}

describe("Play and Faith blocks", () => {
  beforeAll(async () => {
    await getDb();
  });

  it("go on the Planned calendar, evenings and weekends included", async () => {
    const ws = newWorkspace();
    expect(await p.addProtectedBlock(ws, "play", at("2026-12-19T14:00:00"))).toEqual({ ok: true });
    expect(await p.addProtectedBlock(ws, "faith", at("2026-12-15T21:00:00"))).toEqual({ ok: true });
    const list = await p.listProtectedBlocks(ws.ownerId, week);
    expect(list.map((b) => [b.kind, b.start, b.end])).toEqual([
      ["faith", at("2026-12-15T21:00:00"), at("2026-12-15T21:45:00")],
      ["play", at("2026-12-19T14:00:00"), at("2026-12-19T15:30:00")],
    ]);
    const g = await calendarFor(ws, week.start);
    expect([...(g as DemoGateway).state.planned.values()].map((e) => e.title).sort()).toEqual(["Play", "Time with Jesus"]);
  });

  it("move freely within the week; another week needs a reason, logged as an Override", async () => {
    const ws = newWorkspace();
    await p.addProtectedBlock(ws, "play", at("2026-12-16T19:00:00"));
    const [b] = await blocks(ws);
    expect(await p.moveProtectedBlock(ws, b.id, at("2026-12-20T15:00:00"))).toEqual({ ok: true });
    expect(await overrides(ws)).toEqual([]);

    expect(await p.moveProtectedBlock(ws, b.id, at("2026-12-22T15:00:00"))).toEqual({ ok: false, needsReason: true });
    expect((await blocks(ws))[0].start).toEqual(at("2026-12-20T15:00:00"));
    expect(await p.moveProtectedBlock(ws, b.id, at("2026-12-22T15:00:00"), "Away all weekend")).toEqual({ ok: true });
    expect(await overrides(ws)).toEqual([
      expect.objectContaining({ kind: "play-faith", taskTitle: "Play", wallLabel: "Moved Play to another week", reason: "Away all weekend" }),
    ]);
  });

  it("can't be deleted without a reason", async () => {
    const ws = newWorkspace();
    await p.addProtectedBlock(ws, "faith", at("2026-12-20T08:00:00"));
    const [b] = await blocks(ws);
    expect(await p.removeProtectedBlock(ws, b.id, "  ")).toEqual({ ok: false, needsReason: true });
    expect(await blocks(ws)).toHaveLength(1);
    expect(await p.removeProtectedBlock(ws, b.id, "Church camp instead")).toEqual({ ok: true });
    expect(await blocks(ws)).toEqual([]);
    expect(await overrides(ws)).toEqual([expect.objectContaining({ taskTitle: "Time with Jesus", wallLabel: "Gave up Time with Jesus", reason: "Church camp instead" })]);
  });

  it("are Walls for work", async () => {
    const ws = newWorkspace();
    await p.addProtectedBlock(ws, "play", at("2026-12-16T15:00:00"));
    const projectId = await createProject(ws.ownerId, { title: "Work", why: "", home: { kind: "life-admin" } });
    const { id } = await addToInbox(ws.ownerId, "Write proposal");
    await saveTask(ws.ownerId, id, { title: "Write proposal", why: "", projectId, estimateMinutes: 60, dueDate: null, dueKind: "soft", steps: [] }, "ready");
    expect(await placeTask(ws, { taskId: id, start: at("2026-12-16T14:30:00") })).toEqual({
      ok: false,
      wall: { reason: "Play time is protected", overrideKind: "play-faith" },
    });
    expect(await placeTask(ws, { taskId: id, start: at("2026-12-16T11:00:00") })).toEqual({ ok: true });
  });

  it("follow moves and deletes made in Google", async () => {
    const ws = newWorkspace();
    await p.addProtectedBlock(ws, "play", at("2026-12-16T19:00:00"));
    await p.addProtectedBlock(ws, "faith", at("2026-12-17T07:00:00"));
    await syncPlanned(ws);
    const [play, faith] = await blocks(ws);
    const db = await getDb();
    const rows = await db.select().from(schema.protectedBlock).where(eq(schema.protectedBlock.ownerId, ws.ownerId));
    const eventOf = (id: string) => rows.find((r) => r.id === id)!.calendarEventId;

    const g = (await calendarFor(ws, week.start)) as DemoGateway;
    g.externalMove(eventOf(play.id), at("2026-12-18T19:00:00"), at("2026-12-18T20:30:00"));
    g.externalDelete(eventOf(faith.id));
    await g.save();

    expect(await syncPlanned(ws)).toEqual({ moved: 1, removed: 1, intoWalls: 0 });
    expect((await blocks(ws)).map((b) => [b.kind, b.start])).toEqual([["play", at("2026-12-18T19:00:00")]]);
    expect(await listSyncNotices(ws.ownerId)).toEqual([expect.objectContaining({ kind: "removed", taskTitle: "Time with Jesus", taskId: null })]);
  });
});
