import { FakeCalendarGateway } from "./fake";
import { GoogleCalendarGateway } from "./google";
import type { BusyBlock, CalendarGateway } from "./types";

export type { BusyBlock, CalendarGateway, TimeRange } from "./types";
export { FakeCalendarGateway } from "./fake";

export type GatewayContext =
  | { demo: true; demoEvents: BusyBlock[] }
  | { demo: false; getGoogleAccessToken: () => Promise<string> };

/** Demo mode always gets the fake. Only a real, non-demo session ever reaches Google. */
export function calendarGatewayFor(ctx: GatewayContext): CalendarGateway {
  if (ctx.demo) return new FakeCalendarGateway(ctx.demoEvents);
  return new GoogleCalendarGateway(ctx.getGoogleAccessToken);
}
