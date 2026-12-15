import { describe, expect, it, vi } from "vitest";
import { GoogleCalendarGateway } from "./google";

// Response shapes follow the Calendar API v3 reference for calendarList.list and events.list.
const calendarList = {
  items: [
    { id: "me@example.com", summary: "me@example.com", summaryOverride: "Personal" },
    { id: "work-cal", summary: "Work" },
    { id: "hidden-cal", summary: "Old", hidden: true },
  ],
};

const eventsByCalendar: Record<string, unknown> = {
  "me@example.com": {
    items: [
      { id: "dentist", summary: "Dentist", start: { dateTime: "2026-12-17T11:00:00+11:00" }, end: { dateTime: "2026-12-17T12:00:00+11:00" } },
      { id: "bday", summary: "Mum's birthday", start: { date: "2026-12-18" }, end: { date: "2026-12-19" } },
      { id: "free", summary: "Maybe gym", transparency: "transparent", start: { dateTime: "2026-12-16T07:00:00+11:00" }, end: { dateTime: "2026-12-16T08:00:00+11:00" } },
    ],
  },
  "work-cal": {
    items: [
      { id: "standup", summary: "Team planning", start: { dateTime: "2026-12-15T14:00:00+11:00" }, end: { dateTime: "2026-12-15T15:30:00+11:00" } },
      { id: "declined", summary: "All hands", attendees: [{ self: true, responseStatus: "declined" }], start: { dateTime: "2026-12-16T10:00:00+11:00" }, end: { dateTime: "2026-12-16T11:00:00+11:00" } },
      { id: "gone", status: "cancelled", start: { dateTime: "2026-12-16T12:00:00+11:00" }, end: { dateTime: "2026-12-16T13:00:00+11:00" } },
    ],
  },
};

function fakeGoogle() {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer token-123");
    if (url.pathname.endsWith("/users/me/calendarList")) return Response.json(calendarList);
    const match = /\/calendars\/([^/]+)\/events$/.exec(url.pathname);
    if (match) {
      expect(url.searchParams.get("singleEvents")).toBe("true");
      const id = decodeURIComponent(match[1]);
      if (id === "hidden-cal") throw new Error("hidden calendars must not be read");
      return Response.json(eventsByCalendar[id]);
    }
    return new Response("not found", { status: 404 });
  });
}

describe("Google gateway listBusy", () => {
  it("lists timed busy events from every visible calendar, earliest first", async () => {
    const gateway = new GoogleCalendarGateway(async () => "token-123", { fetchImpl: fakeGoogle() as unknown as typeof fetch });
    const busy = await gateway.listBusy({ start: new Date("2026-12-13T13:00:00Z"), end: new Date("2026-12-20T13:00:00Z") });
    expect(busy.map((b) => [b.title, b.calendarName, b.start.toISOString(), b.end.toISOString()])).toEqual([
      ["Team planning", "Work", "2026-12-15T03:00:00.000Z", "2026-12-15T04:30:00.000Z"],
      ["Dentist", "Personal", "2026-12-17T00:00:00.000Z", "2026-12-17T01:00:00.000Z"],
    ]);
  });

  it("reports a failed request instead of pretending the week is empty", async () => {
    const failing = vi.fn(async () => new Response("nope", { status: 401 }));
    const gateway = new GoogleCalendarGateway(async () => "token-123", { fetchImpl: failing as unknown as typeof fetch });
    await expect(gateway.listBusy({ start: new Date(), end: new Date() })).rejects.toThrow(/401/);
  });
});

describe("Google gateway writes", () => {
  const zone = "Australia/Melbourne";

  function recordingGoogle(events: Record<string, unknown>) {
    const calls: { method: string; path: string; body?: unknown }[] = [];
    const impl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const method = init?.method ?? "GET";
      calls.push({ method, path: url.pathname, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (url.pathname.endsWith("/users/me/calendarList")) return Response.json({ items: [{ id: "primary-cal", summary: "Me", accessRole: "owner" }] });
      if (method === "POST" && url.pathname.endsWith("/calendars")) return Response.json({ id: "planned-cal" });
      if (method === "POST" && url.pathname.endsWith("/events")) return Response.json({ id: "evt-1" });
      const m = /\/events\/([^/]+)$/.exec(url.pathname);
      if (m && method === "GET") return events[m[1]] ? Response.json(events[m[1]]) : new Response("", { status: 404 });
      if (m && (method === "PATCH" || method === "DELETE")) return new Response(null, { status: method === "DELETE" ? 204 : 200 });
      return new Response("unexpected", { status: 500 });
    });
    return { calls, gateway: new GoogleCalendarGateway(async () => "t", { fetchImpl: impl as unknown as typeof fetch }) };
  }

  it("creates a Planned calendar when there isn't one, and marks events as ours", async () => {
    const { calls, gateway } = recordingGoogle({});
    const cal = await gateway.ensurePlannedCalendar(zone);
    expect(cal).toBe("planned-cal");
    expect(calls.find((c) => c.method === "POST")?.body).toMatchObject({ summary: "Planned", timeZone: zone });

    await gateway.createPlannedEvent(cal, { title: "Email Sarah", start: new Date("2026-12-17T03:00:00Z"), end: new Date("2026-12-17T03:45:00Z"), timeZone: zone });
    const created = calls.at(-1)!;
    expect(created.path).toBe("/calendar/v3/calendars/planned-cal/events");
    expect(created.body).toMatchObject({ summary: "Email Sarah", extendedProperties: { private: { plannerApp: "1" } } });
  });

  it("refuses to move or delete an event without the app's mark", async () => {
    const { calls, gateway } = recordingGoogle({ "not-ours": { id: "not-ours", summary: "Dentist" } });
    await expect(gateway.movePlannedEvent("planned-cal", "not-ours", { start: new Date(), end: new Date(), timeZone: zone })).rejects.toThrow(/didn't create/);
    await expect(gateway.deletePlannedEvent("planned-cal", "not-ours")).rejects.toThrow(/didn't create/);
    expect(calls.some((c) => c.method === "PATCH" || c.method === "DELETE")).toBe(false);
  });

  it("moves and deletes its own events", async () => {
    const ours = { id: "evt-1", extendedProperties: { private: { plannerApp: "1" } } };
    const { calls, gateway } = recordingGoogle({ "evt-1": ours });
    await gateway.movePlannedEvent("planned-cal", "evt-1", { start: new Date("2026-12-18T00:00:00Z"), end: new Date("2026-12-18T01:00:00Z"), timeZone: zone });
    await gateway.deletePlannedEvent("planned-cal", "evt-1");
    expect(calls.filter((c) => c.method === "PATCH" || c.method === "DELETE").map((c) => c.method)).toEqual(["PATCH", "DELETE"]);
  });
});

describe("Google gateway listPlannedChanges", () => {
  it("does a full list without a token, then follows pages and reports deletions", async () => {
    const seen: URL[] = [];
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      seen.push(url);
      if (url.searchParams.get("syncToken") === "tok-1") {
        if (!url.searchParams.get("pageToken")) {
          return Response.json({
            items: [{ id: "a", start: { dateTime: "2026-12-17T13:00:00+11:00" }, end: { dateTime: "2026-12-17T14:00:00+11:00" } }],
            nextPageToken: "p2",
          });
        }
        return Response.json({ items: [{ id: "b", status: "cancelled" }], nextSyncToken: "tok-2" });
      }
      return Response.json({
        items: [{ id: "a", start: { dateTime: "2026-12-16T10:00:00+11:00" }, end: { dateTime: "2026-12-16T11:00:00+11:00" } }],
        nextSyncToken: "tok-1",
      });
    });
    const gateway = new GoogleCalendarGateway(async () => "token-123", { fetchImpl: fetchImpl as unknown as typeof fetch });

    const first = await gateway.listPlannedChanges("planned-cal", null);
    expect(first).toEqual({
      expired: false,
      nextSyncToken: "tok-1",
      changes: [{ eventId: "a", kind: "present", start: new Date("2026-12-15T23:00:00Z"), end: new Date("2026-12-16T00:00:00Z") }],
    });
    expect(seen[0].searchParams.get("singleEvents")).toBe("true");

    const next = await gateway.listPlannedChanges("planned-cal", "tok-1");
    expect(next).toEqual({
      expired: false,
      nextSyncToken: "tok-2",
      changes: [
        { eventId: "a", kind: "present", start: new Date("2026-12-17T02:00:00Z"), end: new Date("2026-12-17T03:00:00Z") },
        { eventId: "b", kind: "deleted" },
      ],
    });
    expect(seen[2].searchParams.get("pageToken")).toBe("p2");
  });

  it("reports an expired token (410 Gone) so the caller can start over", async () => {
    const fetchImpl = vi.fn(async () => new Response("gone", { status: 410 }));
    const gateway = new GoogleCalendarGateway(async () => "token-123", { fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(await gateway.listPlannedChanges("planned-cal", "old")).toEqual({ expired: true });
  });
});
