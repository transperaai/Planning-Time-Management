import "server-only";
import { DateTime } from "luxon";
import type { BusyBlock } from "@/calendar-gateway";
import type { WeekViewData } from "@/components/week-view";
import { minimumProgress, planningWeekOf, wallsForWeek } from "@/planning-engine";
import { getBoundaries } from "./boundaries";
import { calendarFor } from "./calendar";
import { getCapacitySettings } from "./capacity";
import { hoursLeft } from "./hours-left";
import { getMinimums, listProtectedBlocks } from "./protected";
import { listScheduledBlocks } from "./schedule";
import { listTasks } from "./tasks";
import type { Workspace } from "./workspace";

const hourOf = (time: string) => Number(time.slice(0, 2)) + Number(time.slice(3, 5)) / 60;

/** Everything the week grid needs for the planning week containing `at`. */
export async function loadWeek(workspace: Workspace, at: Date) {
  const boundaries = await getBoundaries(workspace.ownerId);
  const zone = boundaries.timeZone;
  const now = DateTime.now().setZone(zone);
  const week = planningWeekOf(at, zone);
  const monday = DateTime.fromJSDate(week.start, { zone });

  let events: BusyBlock[] = [];
  let calendarProblem = false;
  try {
    events = await (await calendarFor(workspace, at)).listBusy(week);
  } catch (error) {
    console.error("[week] listing busy time failed", error);
    calendarProblem = true;
  }

  const [blocks, ready, capacity, left, kept, minimums] = await Promise.all([
    listScheduledBlocks(workspace.ownerId, week),
    listTasks(workspace.ownerId, ["ready"]),
    getCapacitySettings(workspace.ownerId),
    hoursLeft(workspace),
    listProtectedBlocks(workspace.ownerId, week),
    getMinimums(workspace.ownerId),
  ]);
  const progress = minimumProgress(kept, week, minimums);

  // Show wake to bedtime, stretched to fit any event or block outside it.
  const eventHours = [...events, ...blocks, ...kept].flatMap((e) => {
    const s = DateTime.fromJSDate(e.start, { zone });
    const en = DateTime.fromJSDate(e.end, { zone });
    return [s.hour, en.hasSame(s, "day") ? Math.ceil(en.hour + en.minute / 60) : 24];
  });
  const dayStartHour = Math.max(0, Math.min(Math.floor(hourOf(boundaries.wake)), ...eventHours));
  const dayEndHour = Math.min(24, Math.max(Math.ceil(hourOf(boundaries.sleep)), ...eventHours));

  const data: WeekViewData = {
    timeZone: zone,
    weekStart: monday.toISO()!,
    today: now.toISODate()!,
    dayStartHour,
    dayEndHour,
    walls: wallsForWeek(boundaries, week.start).map((w) => ({ ...w, start: w.start.toISOString(), end: w.end.toISOString() })),
    events: events.map((e) => ({ ...e, start: e.start.toISOString(), end: e.end.toISOString() })),
    blocks: blocks.map((b) => ({ ...b, start: b.start.toISOString(), end: b.end.toISOString() })),
    readyTasks: ready
      .filter((t) => t.estimateMinutes)
      .map((t) => ({ id: t.id, title: t.title, estimateMinutes: t.estimateMinutes! })),
    boundaries,
    bufferPercent: capacity.bufferPercent,
    kept: kept.map((k) => ({ ...k, start: k.start.toISOString(), end: k.end.toISOString() })),
  };

  return { data, week, monday, now, zone, blocks, left, progress, calendarProblem };
}
