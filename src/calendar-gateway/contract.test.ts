import { afterEach, describe, expect, it, vi } from "vitest";
import { calendarGatewayFor, FakeCalendarGateway, type BusyBlock } from "./index";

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
    const gateway = calendarGatewayFor({ demo: true, demoEvents: [] });

    await gateway.listBusy({ start: at("2026-12-14T00:00:00Z"), end: at("2026-12-21T00:00:00Z") });

    expect(gateway.kind).toBe("fake");
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(getToken).not.toHaveBeenCalled();
  });
});
