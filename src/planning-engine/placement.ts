import { DateTime } from "luxon";
import { wallsForWeek, type BoundariesTemplate, type Wall } from "./boundaries";
import type { ProtectedBlockTimes, ProtectedKind } from "./minimums";
import type { TimeRange } from "./week";

export type OverrideKind = "weekday-wall" | "weekend" | "play-faith";

const PROTECTED_REASON: Record<ProtectedKind, string> = {
  play: "Play time is protected",
  faith: "Time with Jesus is protected",
};

export type Placement =
  | { allowed: true }
  | { allowed: false; reason: string; wall: Wall | null; overrideKind: OverrideKind };

/**
 * Can work go in this slot? If not, which Wall does it hit first, in plain words,
 * and what kind of Override would placing it anyway be.
 */
export function checkPlacement(t: BoundariesTemplate, slot: TimeRange, protectedBlocks: ProtectedBlockTimes[] = []): Placement {
  if (!(slot.end > slot.start)) {
    return { allowed: false, reason: "That block has no length.", wall: null, overrideKind: "weekday-wall" };
  }
  // Play and Faith blocks are Walls for work too.
  const kept = protectedBlocks.find((b) => b.start < slot.end && b.end > slot.start);
  if (kept) return { allowed: false, reason: PROTECTED_REASON[kept.kind], wall: null, overrideKind: "play-faith" };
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
