import type { BusyBlock, CalendarGateway, TimeRange } from "./types";

/**
 * Google Calendar implementation. Ticket 06 implements listBusy against the
 * Calendar API using the stored OAuth tokens.
 */
export class GoogleCalendarGateway implements CalendarGateway {
  readonly kind = "google" as const;

  constructor(private readonly getAccessToken: () => Promise<string>) {}

  async listBusy(range: TimeRange): Promise<BusyBlock[]> {
    void range;
    void this.getAccessToken;
    throw new Error("Reading Google Calendar arrives in ticket 06 (week view).");
  }
}
