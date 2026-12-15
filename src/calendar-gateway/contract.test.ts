import { afterEach, describe, expect, it, vi } from "vitest";
import { calendarGatewayFor, fakeCalendarState, FakeCalendarGateway, NotOurEventError, restoreFakeCalendar, storeFakeCalendar, type BusyBlock } from "./index";

const at = (iso: string) => new Date(iso);
const block = (id: string, start: string, end: string): BusyBlock => ({
  id,
  calendarName: "Work",
  title: id,
  start: at(start),
  end: at(end),
});

describe("calendar gateway contract (fake)", () => {
  const events = [
    block("thursday dentist", "2026-12-17T03:00:00Z", "2026-12-17T04:00:00Z"),
    block("tuesday meeting", "2026-12-15T00:00:00Z", "2026-12-15T01:00:00Z"),
    block("next week", "2026-12-22T00:00:00Z", "2026-12-22T01:00:00Z"),
  ];
  const week = { start: at("2026-12-13T13:00:00Z"), end: at("2026-12-20T13:00:00Z") };

  it("lists only events overlapping the range, earliest first", async () => {
    const busy = await new FakeCalendarGateway(events).listBusy(week);
    expect(busy.map((b) => b.id)).toEqual(["tuesday meeting", "thursday dentist"]);
  });

  it("includes events that straddle the edge of the range", async () => {
    const straddler = block("late night", "2026-12-20T12:00:00Z", "2026-12-20T14:00:00Z");
    const busy = await new FakeCalendarGateway([straddler]).listBusy(week);
    expect(busy.map((b) => b.id)).toEqual(["late night"]);
  });

  it("does not let callers change its stored events", async () => {
    const gateway = new FakeCalendarGateway(events);
    const [first] = await gateway.listBusy(week);
    first.title = "changed";
    const [again] = await gateway.listBusy(week);
    expect(again.title).toBe("tuesday meeting");
  });
});

describe("demo mode", () => {
  afterEach(() => vi.restoreAllMocks());

  it("never makes a network request", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const getToken = vi.fn(async () => "should-not-be-used");
    const gateway = calendarGatewayFor({ demo: true, fake: fakeCalendarState() });

    await gateway.listBusy({ start: at("2026-12-14T00:00:00Z"), end: at("2026-12-21T00:00:00Z") });
    const calendarId = await gateway.ensurePlannedCalendar("Australia/Melbourne");
    const id = await gateway.createPlannedEvent(calendarId, { title: "x", start: at("2026-12-17T03:00:00Z"), end: at("2026-12-17T04:00:00Z"), timeZone: "Australia/Melbourne" });
    await gateway.movePlannedEvent(calendarId, id, { start: at("2026-12-17T04:00:00Z"), end: at("2026-12-17T05:00:00Z"), timeZone: "Australia/Melbourne" });
    await gateway.deletePlannedEvent(calendarId, id);

    expect(gateway.kind).toBe("fake");
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(getToken).not.toHaveBeenCalled();
  });
});

describe("Planned calendar (fake)", () => {
  const zone = "Australia/Melbourne";
  const dentist = block("dentist", "2026-12-17T00:00:00Z", "2026-12-17T01:00:00Z");

  it("creates the Planned calendar once and reuses it", async () => {
    const gateway = new FakeCalendarGateway([dentist]);
    const first = await gateway.ensurePlannedCalendar(zone);
    expect(await gateway.ensurePlannedCalendar(zone)).toBe(first);
  });

  it("creates, moves and deletes its own events", async () => {
    const gateway = new FakeCalendarGateway([dentist]);
    const cal = await gateway.ensurePlannedCalendar(zone);
    const id = await gateway.createPlannedEvent(cal, { title: "Email Sarah", start: at("2026-12-17T03:00:00Z"), end: at("2026-12-17T03:45:00Z"), timeZone: zone });
    await gateway.movePlannedEvent(cal, id, { start: at("2026-12-18T00:00:00Z"), end: at("2026-12-18T00:45:00Z"), timeZone: zone });
    expect(gateway.state.planned.get(id)?.start.toISOString()).toBe("2026-12-18T00:00:00.000Z");
    await gateway.deletePlannedEvent(cal, id);
    expect(gateway.state.planned.has(id)).toBe(false);
  });

  it("never edits or deletes events it didn't create", async () => {
    const gateway = new FakeCalendarGateway([dentist]);
    const cal = await gateway.ensurePlannedCalendar(zone);
    await expect(gateway.movePlannedEvent(cal, "dentist", { start: at("2026-12-18T00:00:00Z"), end: at("2026-12-18T01:00:00Z"), timeZone: zone })).rejects.toBeInstanceOf(NotOurEventError);
    await expect(gateway.deletePlannedEvent(cal, "dentist")).rejects.toBeInstanceOf(NotOurEventError);
    await expect(gateway.createPlannedEvent("someone-elses-calendar", { title: "x", start: at("2026-12-18T00:00:00Z"), end: at("2026-12-18T01:00:00Z"), timeZone: zone })).rejects.toThrow();
    expect(await gateway.listBusy({ start: at("2026-12-16T00:00:00Z"), end: at("2026-12-18T00:00:00Z") })).toEqual([dentist]);
  });
});

describe("Planned changes (fake)", () => {
  const zone = "Australia/Melbourne";

  it("lists everything without a token, then only what changed since", async () => {
    const gateway = new FakeCalendarGateway([]);
    const cal = await gateway.ensurePlannedCalendar(zone);
    const a = await gateway.createPlannedEvent(cal, { title: "A", start: at("2026-12-17T03:00:00Z"), end: at("2026-12-17T04:00:00Z"), timeZone: zone });
    const b = await gateway.createPlannedEvent(cal, { title: "B", start: at("2026-12-17T05:00:00Z"), end: at("2026-12-17T06:00:00Z"), timeZone: zone });

    const full = await gateway.listPlannedChanges(cal, null);
    if (full.expired) throw new Error("unexpected");
    expect(full.changes.map((c) => c.eventId).sort()).toEqual([a, b].sort());

    gateway.externalMove(a, at("2026-12-18T03:00:00Z"), at("2026-12-18T04:00:00Z"));
    gateway.externalDelete(b);
    const next = await gateway.listPlannedChanges(cal, full.nextSyncToken);
    expect(next).toEqual({
      expired: false,
      nextSyncToken: expect.any(String),
      changes: [
        { eventId: a, kind: "present", start: at("2026-12-18T03:00:00Z"), end: at("2026-12-18T04:00:00Z") },
        { eventId: b, kind: "deleted" },
      ],
    });

    gateway.expireSyncTokens();
    expect(await gateway.listPlannedChanges(cal, next.expired ? null : next.nextSyncToken)).toEqual({ expired: true });
  });

  it("survives being stored and restored", async () => {
    const gateway = new FakeCalendarGateway([]);
    const cal = await gateway.ensurePlannedCalendar(zone);
    await gateway.createPlannedEvent(cal, { title: "A", start: at("2026-12-17T03:00:00Z"), end: at("2026-12-17T04:00:00Z"), timeZone: zone });
    const stored = JSON.parse(JSON.stringify(storeFakeCalendar(gateway.state)));
    const restored = new FakeCalendarGateway(restoreFakeCalendar(stored, []));
    expect(await restored.listPlannedChanges(cal, null)).toEqual(await gateway.listPlannedChanges(cal, null));
  });
});
