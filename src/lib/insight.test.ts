import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const { getDb } = await import("./db");
const { seedDemoWorkspace } = await import("@/demo/seed-workspace");
const { getInsight } = await import("./insight");
const { syncPlanned, listSyncNotices } = await import("./sync");

const at = (local: string) => new Date(`${local}+11:00`);
const NOW = at("2026-12-14T09:00:00"); // a Monday

let n = 0;
async function seeded() {
  const id = `insight-test-${++n}`;
  const ws = { ownerId: `demo:${id}`, demo: true, viewer: { user: null, demo: { workspaceId: id } } };
  await seedDemoWorkspace(ws.ownerId, NOW);
  return ws;
}
const pick = (rows: { label: string; minutes: number; plannedMinutes: number; actualMinutes: number }[]) =>
  rows.map((r) => [r.label, r.minutes, r.plannedMinutes, r.actualMinutes]);

describe("Insight on the seeded demo month", () => {
  beforeAll(async () => {
    await getDb();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });
  afterAll(() => vi.useRealTimers());

  it("last week: hours by Outcome and Project, Life admin, Play, Faith, other, and planned vs actual", async () => {
    const ws = await seeded();
    const insight = await getInsight(ws, "week", at("2026-12-09T12:00:00"), NOW);
    expect(insight.range.start).toEqual(at("2026-12-07T00:00:00"));
    expect(pick(insight.rows)).toEqual([
      // 95 + 200 + 110 + 90 (the Saturday rescue) logged; booked at 1.5×.
      ["Get more project work", 495, 450, 495],
      ["Look after my health", 80, 90, 80],
      // Reading wasn't logged, so its booked 45m stands in.
      ["Grow closer to Jesus", 45, 45, 0],
      ["Life admin", 280, 225, 280],
      ["Play", 180, 180, 0],
      ["Time with Jesus", 90, 90, 0],
      // The pretend calendar's meetings and appointments.
      ["Other calendar time", 375, 0, 0],
    ]);
    expect(insight.rows[0].projects).toEqual([
      { label: "Set up a client pipeline", minutes: 295 },
      { label: "Refresh my website", minutes: 200 },
    ]);
    expect(insight.minimumWeeks).toEqual({ play: { met: 1, weeks: 1 }, faith: { met: 1, weeks: 1 } });
  });

  it("a month: one short Play week shows, and seeded history survives the first sync", async () => {
    const ws = await seeded();
    await syncPlanned(ws);
    expect(await listSyncNotices(ws.ownerId)).toEqual([]);

    const november = await getInsight(ws, "month", at("2026-11-20T12:00:00"), NOW);
    expect(november.range).toEqual({ start: at("2026-11-01T00:00:00"), end: new Date("2026-12-01T00:00:00+11:00") });
    // Weeks of 9, 16, 23 Nov in full, plus Monday 30 Nov's 10am Task.
    const project = november.rows.find((r) => r.label === "Get more project work")!;
    expect(project.actualMinutes).toBe(3 * (95 + 200 + 110) + 95);
    expect(november.rows.find((r) => r.label === "Other calendar time")!.minutes).toBe(4 * 375);
    // Weeks starting 2, 9, 16, 23, 30 Nov; nothing seeded for the 2nd, and the 23rd had one Play block.
    expect(november.minimumWeeks.play).toEqual({ met: 3, weeks: 5 });
    expect(november.minimumWeeks.faith).toEqual({ met: 4, weeks: 5 });
  });
});
