import "server-only";
import { DateTime } from "luxon";
import { planningWeekOf, weekCapacity, type WeekCapacity } from "@/planning-engine";
import { getBoundaries } from "./boundaries";
import { calendarFor } from "./calendar";
import { getCapacitySettings } from "./capacity";
import { listProtectedBlocks } from "./protected";
import { listScheduledBlocks } from "./schedule";
import type { Workspace } from "./workspace";

export type HoursLeft = { thisWeek: WeekCapacity; nextWeek: WeekCapacity; calendarProblem: boolean };

/** Hours left this week and next, counting events from every calendar and the Scheduled blocks. */
export async function hoursLeft(workspace: Workspace, now = new Date()): Promise<HoursLeft> {
  const [boundaries, settings] = await Promise.all([getBoundaries(workspace.ownerId), getCapacitySettings(workspace.ownerId)]);
  const nextWeekOf = DateTime.fromJSDate(now, { zone: boundaries.timeZone }).plus({ weeks: 1 }).toJSDate();
  let calendarProblem = false;

  const forWeek = async (weekOf: Date) => {
    const week = planningWeekOf(weekOf, boundaries.timeZone);
    let busy: { start: Date; end: Date }[] = [];
    try {
      busy = await (await calendarFor(workspace, weekOf)).listBusy(week);
    } catch (error) {
      console.error("[capacity] listing busy time failed", error);
      calendarProblem = true;
    }
    // Play and Faith blocks in work hours take that time too.
    busy = [...busy, ...(await listProtectedBlocks(workspace.ownerId, week))];
    // Work already done frees its time.
    const scheduled = (await listScheduledBlocks(workspace.ownerId, week)).filter((b) => !b.done);
    return weekCapacity({ boundaries, settings, weekOf, busy, scheduled, now });
  };

  const [thisWeek, nextWeek] = await Promise.all([forWeek(now), forWeek(nextWeekOf)]);
  return { thisWeek, nextWeek, calendarProblem };
}
