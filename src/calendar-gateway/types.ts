/**
 * Calendar gateway: the one door between the app and a calendar provider.
 *
 * Two implementations sit behind it: Google (production) and an in-memory
 * fake (demo mode and tests). The app only ever writes to its own "Planned"
 * calendar and only changes events it created. Later tickets add the
 * Planned-calendar and change-detection methods.
 */
export type BusyBlock = {
  id: string;
  calendarName: string;
  title: string;
  start: Date;
  end: Date;
};

export type TimeRange = { start: Date; end: Date };

export interface CalendarGateway {
  /** Which implementation this is. Useful for logging and tests, never for branching logic. */
  readonly kind: "google" | "fake";
  /** Busy events from all of the user's calendars that overlap the range, earliest first. */
  listBusy(range: TimeRange): Promise<BusyBlock[]>;
}
