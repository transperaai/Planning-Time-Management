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
    const gateway = new GoogleCalendarGateway(async () => "token-123", fakeGoogle() as unknown as typeof fetch);
    const busy = await gateway.listBusy({ start: new Date("2026-12-13T13:00:00Z"), end: new Date("2026-12-20T13:00:00Z") });
    expect(busy.map((b) => [b.title, b.calendarName, b.start.toISOString(), b.end.toISOString()])).toEqual([
      ["Team planning", "Work", "2026-12-15T03:00:00.000Z", "2026-12-15T04:30:00.000Z"],
      ["Dentist", "Personal", "2026-12-17T00:00:00.000Z", "2026-12-17T01:00:00.000Z"],
    ]);
  });

  it("reports a failed request instead of pretending the week is empty", async () => {
    const failing = vi.fn(async () => new Response("nope", { status: 401 }));
    const gateway = new GoogleCalendarGateway(async () => "token-123", failing as unknown as typeof fetch);
    await expect(gateway.listBusy({ start: new Date(), end: new Date() })).rejects.toThrow(/401/);
  });
});
