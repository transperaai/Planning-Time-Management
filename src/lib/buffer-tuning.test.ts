import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const { getDb, schema } = await import("./db");
const { seedDemoWorkspace } = await import("@/demo/seed-workspace");
const { getCapacitySettings } = await import("./capacity");
const { getBufferSuggestion, acceptBufferSuggestion, ignoreBufferSuggestion } = await import("./buffer-tuning");

let n = 0;
async function workspace(seed: boolean) {
  const id = `buffer-test-${++n}`;
  const ownerId = `demo:${id}`;
  if (seed) await seedDemoWorkspace(ownerId);
  return ownerId;
}

describe("Buffer suggestion from real actuals", () => {
  beforeAll(async () => {
    await getDb();
  });

  it("stays quiet without enough history, saying how much more is needed", async () => {
    expect(await getBufferSuggestion(await workspace(false))).toEqual({ kind: "not-enough", have: 0, needed: 10 });
  });

  it("the demo month suggests 1.7×; accepting changes the Buffer for new bookings only", async () => {
    const ownerId = await workspace(true);
    expect(await getBufferSuggestion(ownerId)).toEqual({ kind: "suggest", ratio: 1.7, suggestedPercent: 170, currentPercent: 150 });

    const db = await getDb();
    const before = await db.select().from(schema.scheduledBlock).where(eq(schema.scheduledBlock.ownerId, ownerId));
    expect(await acceptBufferSuggestion(ownerId)).toEqual({ ok: true });
    expect((await getCapacitySettings(ownerId)).bufferPercent).toBe(170);
    expect(await getBufferSuggestion(ownerId)).toEqual({ kind: "matches", ratio: 1.7 });
    const after = await db.select().from(schema.scheduledBlock).where(eq(schema.scheduledBlock.ownerId, ownerId));
    expect(after).toEqual(before);
  });

  it("ignoring keeps it quiet", async () => {
    const ownerId = await workspace(true);
    await ignoreBufferSuggestion(ownerId);
    expect(await getBufferSuggestion(ownerId)).toEqual({ kind: "ignored", ratio: 1.7, suggestedPercent: 170 });
    expect((await getCapacitySettings(ownerId)).bufferPercent).toBe(150);
    expect(await acceptBufferSuggestion(ownerId)).toEqual({ ok: false });
  });
});
