import {
  NotOurEventError,
  type BusyBlock,
  type CalendarGateway,
  type PlannedChange,
  type PlannedChanges,
  type PlannedEventInput,
  type TimeRange,
} from "./types";

export type FakeCalendarState = {
  /** Events already on the user's other calendars. Never changed by the app. */
  busy: BusyBlock[];
  plannedCalendarId: string | null;
  /** Events on the Planned calendar, keyed by id. */
  planned: Map<string, PlannedEventInput>;
  /** Change log for incremental sync: each entry is the sequence number an event last changed at. */
  changedAt: Map<string, number>;
  seq: number;
  /** Sync tokens below this are "expired" (like Google's 410 Gone). */
  tokenFloor: number;
};

export function fakeCalendarState(busy: BusyBlock[] = [], planned: [string, PlannedEventInput][] = []): FakeCalendarState {
  return {
    busy: busy.map((e) => ({ ...e })),
    plannedCalendarId: planned.length ? "fake-planned" : null,
    planned: new Map(planned),
    changedAt: new Map(),
    seq: 0,
    tokenFloor: 0,
  };
}

/** JSON-safe form, so demo mode can keep its pretend Google calendar between requests. */
export type StoredFakeCalendar = {
  plannedCalendarId: string | null;
  planned: [string, { title: string; description?: string; start: string; end: string; timeZone: string }][];
  changedAt: [string, number][];
  seq: number;
  tokenFloor: number;
};

export function storeFakeCalendar(state: FakeCalendarState): StoredFakeCalendar {
  return {
    plannedCalendarId: state.plannedCalendarId,
    planned: [...state.planned].map(([id, e]) => [id, { ...e, start: e.start.toISOString(), end: e.end.toISOString() }]),
    changedAt: [...state.changedAt],
    seq: state.seq,
    tokenFloor: state.tokenFloor,
  };
}

export function restoreFakeCalendar(stored: StoredFakeCalendar, busy: BusyBlock[]): FakeCalendarState {
  return {
    busy: busy.map((e) => ({ ...e })),
    plannedCalendarId: stored.plannedCalendarId,
    planned: new Map(stored.planned.map(([id, e]) => [id, { ...e, start: new Date(e.start), end: new Date(e.end) }])),
    changedAt: new Map(stored.changedAt),
    seq: stored.seq,
    tokenFloor: stored.tokenFloor,
  };
}

let idSeq = 0;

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
    const id = `fake-event-${Date.now().toString(36)}-${++idSeq}`;
    this.state.planned.set(id, { ...event });
    this.touch(id);
    return id;
  }

  async movePlannedEvent(calendarId: string, eventId: string, range: TimeRange & { timeZone: string }): Promise<void> {
    this.assertPlannedCalendar(calendarId);
    const event = this.state.planned.get(eventId);
    if (!event) throw new NotOurEventError(eventId);
    this.state.planned.set(eventId, { ...event, start: range.start, end: range.end });
    this.touch(eventId);
  }

  async deletePlannedEvent(calendarId: string, eventId: string): Promise<void> {
    this.assertPlannedCalendar(calendarId);
    if (this.state.busy.some((e) => e.id === eventId)) throw new NotOurEventError(eventId);
    if (this.state.planned.delete(eventId)) this.touch(eventId);
  }

  async listPlannedChanges(calendarId: string, syncToken: string | null): Promise<PlannedChanges> {
    this.assertPlannedCalendar(calendarId);
    const since = syncToken === null ? null : Number(syncToken);
    if (since !== null && (!Number.isFinite(since) || since < this.state.tokenFloor)) return { expired: true };

    const changes: PlannedChange[] = [];
    if (since === null) {
      for (const [eventId, e] of this.state.planned) changes.push({ eventId, kind: "present", start: e.start, end: e.end });
    } else {
      for (const [eventId, at] of this.state.changedAt) {
        if (at <= since) continue;
        const e = this.state.planned.get(eventId);
        changes.push(e ? { eventId, kind: "present", start: e.start, end: e.end } : { eventId, kind: "deleted" });
      }
    }
    return { expired: false, changes, nextSyncToken: String(this.state.seq) };
  }

  // ── Test and demo helpers: changes made "in Google" by the person, not the app ──

  /** As if the person dragged the event to a new time in Google Calendar. */
  externalMove(eventId: string, start: Date, end: Date) {
    const event = this.state.planned.get(eventId);
    if (!event) throw new Error(`No Planned event ${eventId}`);
    this.state.planned.set(eventId, { ...event, start, end });
    this.touch(eventId);
  }

  /** As if the person deleted the event in Google Calendar. */
  externalDelete(eventId: string) {
    this.state.planned.delete(eventId);
    this.touch(eventId);
  }

  /** As if Google invalidated every sync token handed out so far. */
  expireSyncTokens() {
    this.state.tokenFloor = this.state.seq + 1;
  }

  private touch(eventId: string) {
    this.state.changedAt.set(eventId, ++this.state.seq);
  }

  private assertPlannedCalendar(calendarId: string) {
    if (calendarId !== this.state.plannedCalendarId) {
      throw new Error(`Refusing to touch calendar ${calendarId}: only the Planned calendar is ours.`);
    }
  }
}
