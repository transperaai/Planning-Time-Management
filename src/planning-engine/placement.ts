import { DateTime } from "luxon";
import { wallsForWeek, type BoundariesTemplate, type Wall } from "./boundaries";
import type { TimeRange } from "./week";

export type OverrideKind = "weekday-wall" | "weekend";

export type Placement =
  | { allowed: true }
  | { allowed: false; reason: string; wall: Wall | null; overrideKind: OverrideKind };

/**
 * Can work go in this slot? If not, which Wall does it hit first, in plain words,
 * and what kind of Override would placing it anyway be.
 */
export function checkPlacement(t: BoundariesTemplate, slot: TimeRange): Placement {
  if (!(slot.end > slot.start)) {
    return { allowed: false, reason: "That block has no length.", wall: null, overrideKind: "weekday-wall" };
  }
  // A block can cross midnight into the next week; check both weeks' Walls.
  const walls = [...wallsForWeek(t, slot.start), ...wallsForWeek(t, new Date(slot.end.getTime() - 1))];
  const hit = walls
    .filter((w) => w.start < slot.end && w.end > slot.start)
    .sort((a, b) => a.start.getTime() - b.start.getTime())[0];
  if (!hit) return { allowed: true };

  const weekday = DateTime.fromJSDate(hit.start, { zone: t.timeZone }).weekday;
  const overrideKind: OverrideKind = hit.kind === "day-off" && weekday >= 6 ? "weekend" : "weekday-wall";
  return { allowed: false, reason: hit.label, wall: hit, overrideKind };
}
