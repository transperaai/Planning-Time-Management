import {
  NotOurEventError,
  type BusyBlock,
  type CalendarGateway,
  type PlannedChange,
  type PlannedChanges,
  type PlannedEventInput,
  type TimeRange,
} from "./types";

const API = "https://www.googleapis.com/calendar/v3";

export const PLANNED_CALENDAR_NAME = "Planned";
/** Private extended property that marks events the app created. */
const OWNER_KEY = "plannerApp";

type CalendarListEntry = {
  id: string;
  summary?: string;
  summaryOverride?: string;
  hidden?: boolean;
  accessRole?: string;
};

type GoogleEvent = {
  id: string;
  status?: string;
  summary?: string;
  transparency?: "opaque" | "transparent";
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  attendees?: { self?: boolean; responseStatus?: string }[];
  extendedProperties?: { private?: Record<string, string> };
};

export class GoogleCalendarError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/**
 * Google Calendar implementation. Reads busy time from every calendar in the
 * user's list, and writes only to the app's own "Planned" calendar, only to
 * events it created (marked with a private extended property).
 *
 * The OAuth scopes back this up: calendar.readonly for reading, and
 * calendar.app.created, which only allows writing to calendars the app created.
 */
export class GoogleCalendarGateway implements CalendarGateway {
  readonly kind = "google" as const;
  private plannedCalendarId: string | null;
  private readonly fetchImpl: typeof fetch;

  constructor(
    private readonly getAccessToken: () => Promise<string>,
    options: { plannedCalendarId?: string | null; fetchImpl?: typeof fetch } = {},
  ) {
    this.plannedCalendarId = options.plannedCalendarId ?? null;
    this.fetchImpl = options.fetchImpl ?? ((...args) => fetch(...args));
  }

  private async request<T>(
    method: "GET" | "POST" | "PATCH" | "DELETE",
    path: string,
    params: Record<string, string> = {},
    body?: unknown,
  ): Promise<T | null> {
    const url = new URL(API + path);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    const res = await this.fetchImpl(url, {
      method,
      headers: {
        Authorization: `Bearer ${await this.getAccessToken()}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
    const alreadyGone = method === "DELETE" && (res.status === 404 || res.status === 410);
    if (!res.ok && !alreadyGone) {
      throw new GoogleCalendarError(`Google Calendar ${method} ${path} failed with ${res.status}`, res.status);
    }
    const text = res.status === 204 || alreadyGone ? "" : await res.text();
    return text ? (JSON.parse(text) as T) : null;
  }

  private async calendars(): Promise<CalendarListEntry[]> {
    const items: CalendarListEntry[] = [];
    let pageToken: string | undefined;
    do {
      const page = await this.request<{ items?: CalendarListEntry[]; nextPageToken?: string }>(
        "GET",
        "/users/me/calendarList",
        { minAccessRole: "freeBusyReader", ...(pageToken ? { pageToken } : {}) },
      );
      items.push(...(page?.items ?? []));
      pageToken = page?.nextPageToken;
    } while (pageToken);
    return items.filter((c) => !c.hidden);
  }

  private async events(calendarId: string, range: TimeRange): Promise<GoogleEvent[]> {
    const items: GoogleEvent[] = [];
    let pageToken: string | undefined;
    do {
      const page = await this.request<{ items?: GoogleEvent[]; nextPageToken?: string }>(
        "GET",
        `/calendars/${encodeURIComponent(calendarId)}/events`,
        {
          timeMin: range.start.toISOString(),
          timeMax: range.end.toISOString(),
          singleEvents: "true",
          orderBy: "startTime",
          maxResults: "250",
          ...(pageToken ? { pageToken } : {}),
        },
      );
      items.push(...(page?.items ?? []));
      pageToken = page?.nextPageToken;
    } while (pageToken);
    return items;
  }

  async listBusy(range: TimeRange): Promise<BusyBlock[]> {
    const calendars = (await this.calendars()).filter(
      (c) => c.id !== this.plannedCalendarId && !(c.summary === PLANNED_CALENDAR_NAME && c.accessRole === "owner"),
    );
    const perCalendar = await Promise.all(
      calendars.map(async (cal) => {
        const events = await this.events(cal.id, range);
        return events.filter(isBusy).map(
          (e): BusyBlock => ({
            id: `${cal.id}/${e.id}`,
            calendarName: cal.summaryOverride ?? cal.summary ?? "Calendar",
            title: e.summary ?? "Busy",
            start: new Date(e.start!.dateTime!),
            end: new Date(e.end!.dateTime!),
          }),
        );
      }),
    );
    return perCalendar.flat().sort((a, b) => a.start.getTime() - b.start.getTime());
  }

  async ensurePlannedCalendar(timeZone: string): Promise<string> {
    if (this.plannedCalendarId) return this.plannedCalendarId;
    const existing = (await this.calendars()).find(
      (c) => c.summary === PLANNED_CALENDAR_NAME && c.accessRole === "owner",
    );
    if (existing) return (this.plannedCalendarId = existing.id);
    const created = await this.request<{ id: string }>("POST", "/calendars", {}, {
      summary: PLANNED_CALENDAR_NAME,
      description: "Time blocks placed by Planner.",
      timeZone,
    });
    return (this.plannedCalendarId = created!.id);
  }

  async createPlannedEvent(calendarId: string, event: PlannedEventInput): Promise<string> {
    const created = await this.request<{ id: string }>("POST", `/calendars/${encodeURIComponent(calendarId)}/events`, {}, {
      summary: event.title,
      description: event.description,
      start: { dateTime: event.start.toISOString(), timeZone: event.timeZone },
      end: { dateTime: event.end.toISOString(), timeZone: event.timeZone },
      extendedProperties: { private: { [OWNER_KEY]: "1" } },
    });
    return created!.id;
  }

  private async assertOurs(calendarId: string, eventId: string): Promise<boolean> {
    try {
      const event = await this.request<GoogleEvent>(
        "GET",
        `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      );
      if (event?.extendedProperties?.private?.[OWNER_KEY] !== "1") throw new NotOurEventError(eventId);
      return event.status !== "cancelled";
    } catch (error) {
      if (error instanceof GoogleCalendarError && (error.status === 404 || error.status === 410)) return false;
      throw error;
    }
  }

  async movePlannedEvent(calendarId: string, eventId: string, range: TimeRange & { timeZone: string }): Promise<void> {
    if (!(await this.assertOurs(calendarId, eventId))) throw new GoogleCalendarError("That event is gone from Google.", 404);
    await this.request("PATCH", `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, {}, {
      start: { dateTime: range.start.toISOString(), timeZone: range.timeZone },
      end: { dateTime: range.end.toISOString(), timeZone: range.timeZone },
    });
  }

  /**
   * Incremental sync of the Planned calendar using Google's sync tokens.
   * A 410 Gone means the token expired and a full sync is needed.
   */
  async listPlannedChanges(calendarId: string, syncToken: string | null): Promise<PlannedChanges> {
    const changes: PlannedChange[] = [];
    let pageToken: string | undefined;
    let nextSyncToken: string | undefined;
    try {
      do {
        const page = await this.request<{ items?: GoogleEvent[]; nextPageToken?: string; nextSyncToken?: string }>(
          "GET",
          `/calendars/${encodeURIComponent(calendarId)}/events`,
          {
            maxResults: "250",
            ...(syncToken ? { syncToken } : { singleEvents: "true" }),
            ...(pageToken ? { pageToken } : {}),
          },
        );
        for (const e of page?.items ?? []) {
          if (e.status === "cancelled") changes.push({ eventId: e.id, kind: "deleted" });
          else if (e.start?.dateTime && e.end?.dateTime) {
            changes.push({ eventId: e.id, kind: "present", start: new Date(e.start.dateTime), end: new Date(e.end.dateTime) });
          }
        }
        pageToken = page?.nextPageToken;
        nextSyncToken = page?.nextSyncToken ?? nextSyncToken;
      } while (pageToken);
    } catch (error) {
      if (error instanceof GoogleCalendarError && error.status === 410) return { expired: true };
      throw error;
    }
    return { expired: false, changes, nextSyncToken: nextSyncToken ?? syncToken ?? "" };
  }

  async deletePlannedEvent(calendarId: string, eventId: string): Promise<void> {
    if (!(await this.assertOurs(calendarId, eventId))) return;
    await this.request("DELETE", `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`);
  }
}

/** Timed, confirmed events marked busy, that the user hasn't declined. All-day events don't block time. */
function isBusy(e: GoogleEvent): boolean {
  if (e.status === "cancelled") return false;
  if (e.transparency === "transparent") return false;
  if (!e.start?.dateTime || !e.end?.dateTime) return false;
  if (e.attendees?.some((a) => a.self && a.responseStatus === "declined")) return false;
  return true;
}
