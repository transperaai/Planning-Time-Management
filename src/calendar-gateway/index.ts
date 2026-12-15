import { FakeCalendarGateway, type FakeCalendarState } from "./fake";
import { GoogleCalendarGateway } from "./google";
import type { CalendarGateway } from "./types";

export type { BusyBlock, CalendarGateway, PlannedChange, PlannedChanges, PlannedEventInput, TimeRange } from "./types";
export { NotOurEventError } from "./types";
export {
  FakeCalendarGateway,
  fakeCalendarState,
  restoreFakeCalendar,
  storeFakeCalendar,
  type FakeCalendarState,
  type StoredFakeCalendar,
} from "./fake";

export type GatewayContext =
  | { demo: true; fake: FakeCalendarState }
  | { demo: false; getGoogleAccessToken: () => Promise<string>; plannedCalendarId: string | null };

/** Demo mode always gets the fake. Only a real, non-demo session ever reaches Google. */
export function calendarGatewayFor(ctx: GatewayContext): CalendarGateway {
  if (ctx.demo) return new FakeCalendarGateway(ctx.fake);
  return new GoogleCalendarGateway(ctx.getGoogleAccessToken, { plannedCalendarId: ctx.plannedCalendarId });
}
