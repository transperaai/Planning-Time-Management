import type { BusyBlock, CalendarGateway, TimeRange } from "./types";

/** In-memory calendar used in demo mode and tests. Never touches the network. */
export class FakeCalendarGateway implements CalendarGateway {
  readonly kind = "fake" as const;
  private readonly events: BusyBlock[];

  constructor(events: BusyBlock[] = []) {
    this.events = events.map((e) => ({ ...e }));
  }

  async listBusy(range: TimeRange): Promise<BusyBlock[]> {
    return this.events
      .filter((e) => e.start < range.end && e.end > range.start)
      .sort((a, b) => a.start.getTime() - b.start.getTime())
      .map((e) => ({ ...e }));
  }
}
