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
const { saveCapacitySettings } = await import("./capacity");

const ownerId = "demo:schedule-test";
const workspace = { ownerId, demo: true, viewer: { user: null, demo: { workspaceId: "schedule-test" } } };
const at = (local: string) => new Date(`${local}+11:00`);

async function readyTask(title: string, estimateMinutes: number) {
  const projectId = await createProject(ownerId, { title: `${title} project`, why: "", home: { kind: "life-admin" } });
  const { id } = await addToInbox(ownerId, title);
  await saveTask(ownerId, id, { title, why: "", projectId, estimateMinutes, dueDate: null, dueKind: "soft", steps: [] }, "ready");
  return id;
}

describe("placing Tasks on the calendar", () => {
  beforeAll(async () => {
    await getDb();
  });

  it("schedules a Ready Task in work hours", async () => {
    const id = await readyTask("Email Sarah", 45);
    expect(await placeTask(workspace, { taskId: id, start: at("2026-12-17T14:00:00") })).toEqual({ ok: true });
    const db = await getDb();
    const [block] = await db.select().from(schema.scheduledBlock).where(eq(schema.scheduledBlock.taskId, id));
    expect(block.end.getTime() - block.start.getTime()).toBe(70 * 60_000); // 45m Estimate × 1.5 Buffer, rounded up to 5m
    const [task] = await db.select().from(schema.task).where(eq(schema.task.id, id));
    expect(task.status).toBe("scheduled");
  });

  it("refuses a Wall without a reason and records an Override with one", async () => {
    const id = await readyTask("Fix invoice", 30);
    expect(await placeTask(workspace, { taskId: id, start: at("2026-12-19T10:00:00") })).toEqual({
      ok: false,
      wall: { reason: "Weekends are for rest", overrideKind: "weekend" },
    });
    expect(await placeTask(workspace, { taskId: id, start: at("2026-12-19T10:00:00"), overrideReason: "  Launch is Monday " })).toEqual({ ok: true });

    const db = await getDb();
    const overrides = await db.select().from(schema.override).where(eq(schema.override.taskId, id));
    expect(overrides).toHaveLength(1);
    expect(overrides[0]).toMatchObject({ kind: "weekend", reason: "Launch is Monday", wallLabel: "Weekends are for rest", taskTitle: "Fix invoice" });
  });

  it("unscheduling sends the Task back to Ready", async () => {
    const id = await readyTask("Draft copy", 60);
    await placeTask(workspace, { taskId: id, start: at("2026-12-16T10:00:00") });
    await unscheduleTask(workspace, id);
    const db = await getDb();
    const [task] = await db.select().from(schema.task).where(eq(schema.task.id, id));
    expect(task.status).toBe("ready");
    expect(await db.select().from(schema.scheduledBlock).where(eq(schema.scheduledBlock.taskId, id))).toEqual([]);
  });

  it("won't schedule a Task that isn't Ready", async () => {
    const { id } = await addToInbox(ownerId, "Just an idea");
    expect(await placeTask(workspace, { taskId: id, start: at("2026-12-17T14:00:00") })).toMatchObject({ ok: false });
  });

  it("books new blocks with the current Buffer, and a move keeps a block's length", async () => {
    const id = await readyTask("Plan the workshop", 60);
    const db = await getDb();
    const length = async () => {
      const [b] = await db.select().from(schema.scheduledBlock).where(eq(schema.scheduledBlock.taskId, id));
      return (b.end.getTime() - b.start.getTime()) / 60_000;
    };
    await placeTask(workspace, { taskId: id, start: at("2026-12-15T10:00:00") });
    expect(await length()).toBe(90);

    expect(await saveCapacitySettings(ownerId, { bufferPercent: 200, focusMinutesPerDay: 300, weeklyBufferPercent: 10 })).toEqual([]);
    await placeTask(workspace, { taskId: id, start: at("2026-12-15T13:00:00") });
    expect(await length()).toBe(90);

    await unscheduleTask(workspace, id);
    await placeTask(workspace, { taskId: id, start: at("2026-12-15T13:00:00") });
    expect(await length()).toBe(120);
    expect(await saveCapacitySettings(ownerId, { bufferPercent: 90, focusMinutesPerDay: 300, weeklyBufferPercent: 10 })).toHaveLength(1);
  });
});
