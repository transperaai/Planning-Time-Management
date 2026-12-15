import {
  NotOurEventError,
  type BusyBlock,
  type CalendarGateway,
  type PlannedEventInput,
  type TimeRange,
} from "./types";

export type FakeCalendarState = {
  /** Events already on the user's other calendars. Never changed by the app. */
  busy: BusyBlock[];
  plannedCalendarId: string | null;
  /** Events on the Planned calendar, keyed by id. */
  planned: Map<string, PlannedEventInput>;
};

export function fakeCalendarState(busy: BusyBlock[] = [], planned: [string, PlannedEventInput][] = []): FakeCalendarState {
  return {
    busy: busy.map((e) => ({ ...e })),
    plannedCalendarId: planned.length ? "fake-planned" : null,
    planned: new Map(planned),
  };
}

let seq = 0;

/** In-memory calendar used in demo mode and tests. Never touches the network. */
export class FakeCalendarGateway implements CalendarGateway {
  readonly kind = "fake" as const;
  readonly state: FakeCalendarState;

  constructor(stateOrEvents: FakeCalendarState | BusyBlock[] = []) {
    this.state = Array.isArray(stateOrEvents) ? fakeCalendarState(stateOrEvents) : stateOrEvents;
  }

  async listBusy(range: TimeRange): Promise<BusyBlock[]> {
    return this.state.busy
      .filter((e) => e.start < range.end && e.end > range.start)
      .sort((a, b) => a.start.getTime() - b.start.getTime())
      .map((e) => ({ ...e }));
  }

  async ensurePlannedCalendar(timeZone: string): Promise<string> {
    void timeZone;
    this.state.plannedCalendarId ??= "fake-planned";
    return this.state.plannedCalendarId;
  }

  async createPlannedEvent(calendarId: string, event: PlannedEventInput): Promise<string> {
    this.assertPlannedCalendar(calendarId);
    const id = `fake-event-${Date.now().toString(36)}-${++seq}`;
    this.state.planned.set(id, { ...event });
    return id;
  }

  async movePlannedEvent(calendarId: string, eventId: string, range: TimeRange & { timeZone: string }): Promise<void> {
    this.assertPlannedCalendar(calendarId);
    const event = this.state.planned.get(eventId);
    if (!event) throw new NotOurEventError(eventId);
    this.state.planned.set(eventId, { ...event, start: range.start, end: range.end });
  }

  async deletePlannedEvent(calendarId: string, eventId: string): Promise<void> {
    this.assertPlannedCalendar(calendarId);
    if (this.state.busy.some((e) => e.id === eventId)) throw new NotOurEventError(eventId);
    this.state.planned.delete(eventId);
  }

  private assertPlannedCalendar(calendarId: string) {
    if (calendarId !== this.state.plannedCalendarId) {
      throw new Error(`Refusing to write to calendar ${calendarId}: only the Planned calendar is ours.`);
    }
  }
}
