import type { BusyBlock, CalendarGateway, TimeRange } from "./types";

const API = "https://www.googleapis.com/calendar/v3";

type CalendarListEntry = { id: string; summary?: string; summaryOverride?: string; selected?: boolean; hidden?: boolean };
type GoogleEvent = {
  id: string;
  status?: string;
  summary?: string;
  transparency?: "opaque" | "transparent";
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  attendees?: { self?: boolean; responseStatus?: string }[];
};

export class GoogleCalendarError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/**
 * Google Calendar implementation. Reads busy time from every calendar the user
 * has in their list. Later tickets add the "Planned" calendar writes.
 */
export class GoogleCalendarGateway implements CalendarGateway {
  readonly kind = "google" as const;

  constructor(
    private readonly getAccessToken: () => Promise<string>,
    private readonly fetchImpl: typeof fetch = (...args) => fetch(...args),
  ) {}

  private async get<T>(path: string, params: Record<string, string> = {}): Promise<T> {
    const url = new URL(API + path);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    const res = await this.fetchImpl(url, {
      headers: { Authorization: `Bearer ${await this.getAccessToken()}` },
      cache: "no-store",
    });
    if (!res.ok) throw new GoogleCalendarError(`Google Calendar ${path} failed with ${res.status}`, res.status);
    return (await res.json()) as T;
  }

  private async calendars(): Promise<CalendarListEntry[]> {
    const items: CalendarListEntry[] = [];
    let pageToken: string | undefined;
    do {
      const page = await this.get<{ items?: CalendarListEntry[]; nextPageToken?: string }>("/users/me/calendarList", {
        minAccessRole: "freeBusyReader",
        ...(pageToken ? { pageToken } : {}),
      });
      items.push(...(page.items ?? []));
      pageToken = page.nextPageToken;
    } while (pageToken);
    return items.filter((c) => !c.hidden);
  }

  private async events(calendarId: string, range: TimeRange): Promise<GoogleEvent[]> {
    const items: GoogleEvent[] = [];
    let pageToken: string | undefined;
    do {
      const page = await this.get<{ items?: GoogleEvent[]; nextPageToken?: string }>(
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
      items.push(...(page.items ?? []));
      pageToken = page.nextPageToken;
    } while (pageToken);
    return items;
  }

  async listBusy(range: TimeRange): Promise<BusyBlock[]> {
    const calendars = await this.calendars();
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
}

/** Timed, confirmed events marked busy, that the user hasn't declined. All-day events don't block time. */
function isBusy(e: GoogleEvent): boolean {
  if (e.status === "cancelled") return false;
  if (e.transparency === "transparent") return false;
  if (!e.start?.dateTime || !e.end?.dateTime) return false;
  if (e.attendees?.some((a) => a.self && a.responseStatus === "declined")) return false;
  return true;
}
