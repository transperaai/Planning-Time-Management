/**
 * Calendar gateway: the one door between the app and a calendar provider.
 *
 * Two implementations sit behind it: Google (production) and an in-memory
 * fake (demo mode and tests). The app only ever writes to its own "Planned"
 * calendar and only changes events it created.
 */
export type BusyBlock = {
  id: string;
  calendarName: string;
  title: string;
  start: Date;
  end: Date;
};

export type TimeRange = { start: Date; end: Date };

export type PlannedEventInput = { title: string; description?: string; start: Date; end: Date; timeZone: string };

export class NotOurEventError extends Error {
  constructor(eventId: string) {
    super(`Refusing to change event ${eventId}: the app didn't create it.`);
  }
}

export interface CalendarGateway {
  /** Which implementation this is. Useful for logging and tests, never for branching logic. */
  readonly kind: "google" | "fake";
  /** Busy events from all of the user's calendars (except Planned) that overlap the range, earliest first. */
  listBusy(range: TimeRange): Promise<BusyBlock[]>;
  /** The id of the "Planned" calendar, creating it the first time (or reusing one that exists). */
  ensurePlannedCalendar(timeZone: string): Promise<string>;
  /** Creates an event on the Planned calendar and returns its id. */
  createPlannedEvent(calendarId: string, event: PlannedEventInput): Promise<string>;
  /** Moves an event the app created. Throws NotOurEventError for anything else. */
  movePlannedEvent(calendarId: string, eventId: string, range: TimeRange & { timeZone: string }): Promise<void>;
  /** Deletes an event the app created. Already gone is fine. Throws NotOurEventError for anything else. */
  deletePlannedEvent(calendarId: string, eventId: string): Promise<void>;
}
