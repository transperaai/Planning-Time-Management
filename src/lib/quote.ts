import "server-only";
import { DateTime } from "luxon";
import { bufferedMinutes, quote, type Quote } from "@/planning-engine";
import { getBoundaries } from "./boundaries";
import { planningInputs } from "./gate";
import type { Workspace } from "./workspace";

/** How far ahead a Quote looks before saying "not in the next six months". */
const QUOTE_HORIZON_WEEKS = 26;

/** Works out a Quote. Reads the calendar and the plan; changes nothing. */
export async function quoteFor(workspace: Workspace, estimateMinutes: number, startDate: string | null, now = new Date()): Promise<Quote> {
  const zone = (await getBoundaries(workspace.ownerId)).timeZone;
  const today = DateTime.fromJSDate(now, { zone }).toISODate()!;
  const start = startDate && startDate > today ? startDate : null;
  const until = DateTime.fromISO(start ?? today, { zone }).plus({ weeks: QUOTE_HORIZON_WEEKS }).toISODate()!;
  const { settings, days, commitments } = await planningInputs(workspace, until, new Set(), now);
  return quote({ needMinutes: bufferedMinutes(estimateMinutes, settings.bufferPercent), days, commitments, startDate: start });
}
