import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const { getDb } = await import("./db");
const { addToInbox, deleteInboxItem, inboxCount } = await import("./inbox");
const { parkTask } = await import("./someday");
const { addProtectedBlock } = await import("./protected");
const { calendarFor } = await import("./calendar");
const r = await import("./ritual");
type DemoGateway = import("./calendar").DemoCalendarGateway;

const at = (local: string) => new Date(`${local}+11:00`);
let n = 0;
function newWorkspace() {
  const id = `ritual-test-${++n}`;
  return { ownerId: `demo:${id}`, demo: true, viewer: { user: null, demo: { workspaceId: id } } };
}
type Ws = ReturnType<typeof newWorkspace>;

async function plannedEvents(ws: Ws, weekOf: Date) {
  const g = (await calendarFor(ws, weekOf)) as DemoGateway;
  return [...g.state.planned.values()].map((e) => ({ title: e.title, start: e.start }));
}

describe("Friday Ritual", () => {
  beforeAll(async () => {
    await getDb();
    vi.useFakeTimers({ toFake: ["Date"] });
  });
  afterAll(() => vi.useRealTimers());

  it("nudges from Friday 4:30pm until next week is planned", async () => {
    const ws = newWorkspace();
    expect(await r.ritualNudge(ws.ownerId, at("2026-12-18T16:00:00"))).toBe(false);
    expect(await r.ritualNudge(ws.ownerId, at("2026-12-18T16:30:00"))).toBe(true);
    expect(await r.ritualNudge(ws.ownerId, at("2026-12-20T21:00:00"))).toBe(true);
    expect(await r.ritualNudge(ws.ownerId, at("2026-12-21T09:00:00"))).toBe(false);
  });

  it("walks the four steps in order, saving progress, and won't skip the Inbox or the minimums", async () => {
    const ws = newWorkspace();
    const now = at("2026-12-18T16:35:00");
    vi.setSystemTime(now);
    const a = await addToInbox(ws.ownerId, "Call the bank");
    const b = await addToInbox(ws.ownerId, "Learn Spanish");

    const ritual = await r.startRitual(ws, now);
    expect(ritual).toMatchObject({ step: "inbox", completedAt: null, week: { start: at("2026-12-21T00:00:00") } });
    // Starting again resumes the same one.
    expect((await r.startRitual(ws, now)).id).toBe(ritual.id);

    expect(await r.goToRitualStep(ws, "review", now)).toEqual({ ok: false, message: "2 things left in the Inbox." });
    await deleteInboxItem(ws.ownerId, a.id);
    await parkTask(ws, b.id);
    expect(await inboxCount(ws.ownerId)).toBe(0);
    expect(await r.goToRitualStep(ws, "review", now)).toEqual({ ok: true });
    expect(await r.goToRitualStep(ws, "protect", now)).toEqual({ ok: true });
    expect(await r.goToRitualStep(ws, "plan", now)).toEqual({ ok: false, message: "Place next week's Play and Time with Jesus first." });
    expect(await r.finishRitual(ws, now)).toMatchObject({ ok: false });
    expect((await r.currentRitual(ws.ownerId, now))?.step).toBe("protect");

    // Play 2 × 90m and Faith 2 × 45m next week meets the defaults (3h and 1h 30m).
    await addProtectedBlock(ws, "play", at("2026-12-26T14:00:00"));
    await addProtectedBlock(ws, "play", at("2026-12-27T14:00:00"));
    await addProtectedBlock(ws, "faith", at("2026-12-21T07:00:00"));
    await addProtectedBlock(ws, "faith", at("2026-12-23T07:00:00"));
    expect(await r.goToRitualStep(ws, "plan", now)).toEqual({ ok: true });
    // Going back is always fine.
    expect(await r.goToRitualStep(ws, "inbox", now)).toEqual({ ok: true });

    expect(await r.finishRitual(ws, now)).toEqual({ ok: true });
    expect((await r.currentRitual(ws.ownerId, now))?.completedAt).toEqual(now);
    expect(await r.ritualNudge(ws.ownerId, at("2026-12-19T10:00:00"))).toBe(false);

    const summary = await r.ritualSummary(ws.ownerId, ritual.week);
    expect(summary).toMatchObject({ tasks: 0, minimums: { allMet: true }, nextReminder: at("2026-12-25T16:30:00") });
  });

  it("books the next nudge on the Planned calendar and moves it when the setting changes", async () => {
    const ws = newWorkspace();
    const now = at("2026-12-14T09:00:00");
    vi.setSystemTime(now);
    expect(await r.bookRitualReminder(ws, now)).toEqual(at("2026-12-18T16:30:00"));
    expect(await r.bookRitualReminder(ws, now)).toEqual(at("2026-12-18T16:30:00")); // no double booking
    expect(await plannedEvents(ws, now)).toEqual([{ title: r.RITUAL_EVENT_TITLE, start: at("2026-12-18T16:30:00") }]);

    expect(await r.saveRitualReminder(ws, { weekday: 7, time: "19:00" }, now)).toEqual([]);
    expect(await r.getRitualReminder(ws.ownerId)).toEqual({ weekday: 7, time: "19:00" });
    expect(await plannedEvents(ws, now)).toEqual([{ title: r.RITUAL_EVENT_TITLE, start: at("2026-12-20T19:00:00") }]);
    expect(await r.saveRitualReminder(ws, { weekday: 5, time: "4:30pm" }, now)).toEqual(["Pick a time like 16:30."]);
  });
});
