"use client";

import { DateTime } from "luxon";
import { useState, useTransition } from "react";
import { placeTaskAction, unscheduleTaskAction } from "@/app/week/actions";
import { bufferedMinutes, checkPlacement, formatBufferedEstimate, type BoundariesTemplate, type WallKind } from "@/planning-engine";

export type WeekViewData = {
  timeZone: string;
  weekStart: string; // ISO, Monday 00:00 local
  today: string; // ISO date YYYY-MM-DD, local
  dayStartHour: number;
  dayEndHour: number;
  walls: { start: string; end: string; kind: WallKind; label: string }[];
  events: { id: string; title: string; calendarName: string; start: string; end: string }[];
  blocks: { taskId: string; title: string; start: string; end: string; estimateMinutes: number }[];
  readyTasks: { id: string; title: string; estimateMinutes: number }[];
  boundaries: BoundariesTemplate;
  /** Ready Tasks are booked at their Estimate padded by this (150 = 1.5×). */
  bufferPercent: number;
};

type Pending = { taskId: string; title: string; start: string; reason: string };
const SNAP_MINUTES = 15;
const DRAG_TYPE = "application/x-planner-task";

const HOUR_PX = 44;

const WALL_STYLE: Record<WallKind, string> = {
  sleep: "bg-[#c9ccd4]/70",
  "before-work": "bg-[repeating-linear-gradient(135deg,#ebe8e1_0_6px,#e2ded5_6px_12px)]",
  "after-work": "bg-[repeating-linear-gradient(135deg,#ebe8e1_0_6px,#e2ded5_6px_12px)]",
  "screens-off": "bg-[repeating-linear-gradient(135deg,#e8e2f1_0_6px,#ded6ea_6px_12px)]",
  "day-off": "bg-[repeating-linear-gradient(135deg,#efe8d8_0_6px,#e7dec9_6px_12px)]",
};

type Positioned<T> = T & { col: number; cols: number };

/** Side-by-side columns for overlapping events within a day. */
function layoutOverlaps<T extends { s: number; e: number }>(items: T[]): Positioned<T>[] {
  const sorted = [...items].sort((a, b) => a.s - b.s || b.e - a.e);
  const out: Positioned<T>[] = [];
  let cluster: Positioned<T>[] = [];
  let clusterEnd = -Infinity;
  const flush = () => {
    const cols = Math.max(1, ...cluster.map((c) => c.col + 1));
    for (const c of cluster) c.cols = cols;
    out.push(...cluster);
    cluster = [];
  };
  for (const item of sorted) {
    if (item.s >= clusterEnd) {
      flush();
      clusterEnd = -Infinity;
    }
    const used = new Set(cluster.filter((c) => c.e > item.s).map((c) => c.col));
    let col = 0;
    while (used.has(col)) col++;
    cluster.push({ ...item, col, cols: 1 });
    clusterEnd = Math.max(clusterEnd, item.e);
  }
  flush();
  return out;
}

export function WeekView({ data }: { data: WeekViewData }) {
  const zone = data.timeZone;
  const { dayStartHour: from, dayEndHour: to } = data;
  const [refused, setRefused] = useState<Pending | null>(null);
  const [overriding, setOverriding] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [dropHint, setDropHint] = useState<{ day: string; hour: number } | null>(null);
  const [pending, startTransition] = useTransition();

  const lengthOf = (taskId: string) => {
    const ready = data.readyTasks.find((t) => t.id === taskId);
    if (ready) return bufferedMinutes(ready.estimateMinutes, data.bufferPercent);
    const block = data.blocks.find((b) => b.taskId === taskId);
    return block ? (Date.parse(block.end) - Date.parse(block.start)) / 60_000 : 0;
  };
  const titleOf = (taskId: string) =>
    data.readyTasks.find((t) => t.id === taskId)?.title ?? data.blocks.find((b) => b.taskId === taskId)?.title ?? "";

  function place(taskId: string, start: DateTime, reason?: string) {
    setMessage(null);
    startTransition(async () => {
      const result = await placeTaskAction(taskId, start.toUTC().toISO()!, reason);
      if (result.ok) {
        setRefused(null);
        setOverriding(false);
        setOverrideReason("");
      } else if ("wall" in result) {
        setRefused({ taskId, title: titleOf(taskId), start: start.toISO()!, reason: result.wall.reason });
      } else {
        setMessage(result.message);
      }
    });
  }

  function drop(taskId: string, start: DateTime) {
    const minutes = lengthOf(taskId);
    const check = checkPlacement(data.boundaries, {
      start: start.toJSDate(),
      end: start.plus({ minutes }).toJSDate(),
    });
    if (!check.allowed) {
      setOverriding(false);
      setOverrideReason("");
      setRefused({ taskId, title: titleOf(taskId), start: start.toISO()!, reason: check.reason });
      return;
    }
    place(taskId, start);
  }

  function slotAt(day: DateTime, e: React.DragEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const hours = from + (e.clientY - rect.top) / HOUR_PX;
    const minutes = Math.floor((hours * 60) / SNAP_MINUTES) * SNAP_MINUTES;
    return day.startOf("day").plus({ minutes: Math.max(0, minutes) });
  }
  const monday = DateTime.fromISO(data.weekStart, { zone });
  const days = Array.from({ length: 7 }, (_, i) => monday.plus({ days: i }));
  const height = (to - from) * HOUR_PX;

  // Hours since local midnight of `day`, clamped to the visible range.
  const hourOf = (iso: string, day: DateTime) => {
    const t = DateTime.fromISO(iso, { zone });
    if (t < day.startOf("day")) return from;
    if (t >= day.plus({ days: 1 }).startOf("day")) return to;
    return Math.min(to, Math.max(from, t.hour + t.minute / 60));
  };
  const onDay = (item: { start: string; end: string }, day: DateTime) =>
    DateTime.fromISO(item.start, { zone }) < day.plus({ days: 1 }).startOf("day") &&
    DateTime.fromISO(item.end, { zone }) > day.startOf("day");
  const clock = (iso: string) => DateTime.fromISO(iso, { zone }).toFormat("h:mma").replace(":00", "").toLowerCase();

  return (
    <div className="mt-6 grid gap-4 lg:grid-cols-[14rem_1fr]">
      <aside aria-label="Ready to schedule" className="rounded-2xl border border-line bg-card p-3 lg:self-start">
        <h2 className="text-sm font-semibold">Ready to schedule</h2>
        <p className="text-xs text-muted">Drag a Task onto a free slot.</p>
        {data.readyTasks.length === 0 ? (
          <p className="mt-3 text-sm text-muted">Nothing Ready. Process something from your Inbox first.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {data.readyTasks.map((t) => (
              <li
                key={t.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(DRAG_TYPE, t.id);
                  e.dataTransfer.effectAllowed = "move";
                }}
                className="cursor-grab rounded-lg border border-[#a9cbb7] bg-[#e3f0e8] px-2.5 py-1.5 text-sm active:cursor-grabbing"
              >
                <span className="block">{t.title}</span>
                <span className="text-xs text-muted">{formatBufferedEstimate(t.estimateMinutes, data.bufferPercent)}</span>
              </li>
            ))}
          </ul>
        )}
        {message && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {message}
          </p>
        )}
        {pending && <p className="mt-3 text-xs text-muted">Updating your calendar…</p>}
      </aside>

    <div className="overflow-x-auto rounded-2xl border border-line bg-card p-3">
      <div className="grid min-w-[760px] grid-cols-[3rem_repeat(7,1fr)] gap-1">
        <span />
        {days.map((d) => {
          const isToday = d.toISODate() === data.today;
          return (
            <div key={d.toISODate()} className="pb-2 text-center text-sm">
              <span className={isToday ? "font-semibold text-accent" : "text-muted"}>{d.toFormat("ccc")}</span>{" "}
              <span className={isToday ? "rounded-full bg-accent px-1.5 text-white" : ""}>{d.toFormat("d")}</span>
            </div>
          );
        })}

        <div className="relative text-right text-[11px] text-muted" style={{ height }}>
          {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((h) => (
            <span key={h} className="absolute right-1 -translate-y-1/2" style={{ top: (h - from) * HOUR_PX }}>
              {h === 12 ? "12pm" : h === 24 ? "12am" : h < 12 ? `${h}am` : `${h - 12}pm`}
            </span>
          ))}
        </div>

        {days.map((day) => {
          const walls = data.walls.filter((w) => onDay(w, day));
          const events = layoutOverlaps(
            data.events
              .filter((e) => onDay(e, day))
              .map((e) => ({ ...e, s: hourOf(e.start, day), e: hourOf(e.end, day) }))
              .filter((e) => e.e > e.s),
          );
          return (
            <div
              key={day.toISODate()}
              role="group"
              aria-label={day.toFormat("cccc d LLLL")}
              className="relative overflow-hidden rounded-md border border-line bg-white"
              style={{ height }}
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
                e.preventDefault();
                const slot = slotAt(day, e);
                setDropHint({ day: day.toISODate()!, hour: slot.hour + slot.minute / 60 });
              }}
              onDragLeave={() => setDropHint(null)}
              onDrop={(e) => {
                const taskId = e.dataTransfer.getData(DRAG_TYPE);
                setDropHint(null);
                if (!taskId) return;
                e.preventDefault();
                drop(taskId, slotAt(day, e));
              }}
            >
              {dropHint?.day === day.toISODate() && (
                <div
                  className="pointer-events-none absolute inset-x-0 z-20 border-t-2 border-accent"
                  style={{ top: (dropHint.hour - from) * HOUR_PX }}
                />
              )}
              {Array.from({ length: to - from }, (_, i) => (
                <div key={i} className="absolute inset-x-0 border-t border-line/60" style={{ top: i * HOUR_PX }} />
              ))}
              {walls.map((w) => {
                const s = hourOf(w.start, day);
                const e = hourOf(w.end, day);
                if (e <= s) return null;
                return (
                  <div
                    key={w.start}
                    title={w.label}
                    data-wall={w.kind}
                    className={`group absolute inset-x-0 ${WALL_STYLE[w.kind]}`}
                    style={{ top: (s - from) * HOUR_PX, height: (e - s) * HOUR_PX }}
                  >
                    <span className="pointer-events-none absolute top-1 left-1 hidden rounded bg-white/90 px-1.5 py-0.5 text-[11px] text-foreground shadow-sm group-hover:block">
                      {w.label}
                    </span>
                  </div>
                );
              })}
              {events.map((e) => (
                <div
                  key={e.id}
                  data-event
                  title={`${e.title} · ${clock(e.start)}–${clock(e.end)} · ${e.calendarName}`}
                  className="absolute overflow-hidden rounded-md border border-[#b9c4d6] bg-[#e8edf6] px-1.5 py-0.5 text-[11px] leading-tight text-[#2b3a52]"
                  style={{
                    top: (e.s - from) * HOUR_PX + 1,
                    height: Math.max(18, (e.e - e.s) * HOUR_PX - 2),
                    left: `calc(${(e.col / e.cols) * 100}% + 2px)`,
                    width: `calc(${100 / e.cols}% - 4px)`,
                  }}
                >
                  <span className="block truncate font-medium">{e.title}</span>
                  <span className="block truncate opacity-75">
                    {clock(e.start)}–{clock(e.end)}
                  </span>
                </div>
              ))}
              {data.blocks
                .filter((b) => onDay(b, day))
                .map((b) => {
                  const s = hourOf(b.start, day);
                  const en = hourOf(b.end, day);
                  return (
                    <div
                      key={b.taskId}
                      draggable
                      data-scheduled
                      aria-label={`${b.title}, ${clock(b.start)}–${clock(b.end)}`}
                      onDragStart={(e) => {
                        e.dataTransfer.setData(DRAG_TYPE, b.taskId);
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      className="group absolute inset-x-1 z-10 cursor-grab overflow-hidden rounded-md border border-[#7fb397] bg-[#d3eadb] px-1.5 py-0.5 text-[11px] leading-tight text-[#1f4d36] shadow-sm"
                      style={{ top: (s - from) * HOUR_PX + 1, height: Math.max(18, (en - s) * HOUR_PX - 2) }}
                    >
                      <span className="block truncate pr-4 font-medium">{b.title}</span>
                      <span className="block truncate opacity-75">
                        {clock(b.start)}–{clock(b.end)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Unschedule ${b.title}`}
                        title="Take it off the calendar"
                        onClick={() =>
                          startTransition(async () => {
                            const r = await unscheduleTaskAction(b.taskId);
                            if (!r.ok) setMessage(r.message ?? "Something went wrong.");
                          })
                        }
                        className="absolute top-0.5 right-1 hidden text-sm leading-none group-hover:block focus:block"
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
            </div>
          );
        })}
      </div>
    </div>

      {refused && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 px-4">
          <div role="dialog" aria-label="Can't place this" className="w-full max-w-md rounded-2xl border border-line bg-card p-5 shadow-xl">
            <p className="text-lg font-medium">
              Can&apos;t place this: {refused.reason.charAt(0).toLowerCase() + refused.reason.slice(1)}.
            </p>
            <p className="mt-1 text-sm text-muted">
              “{refused.title}” at {DateTime.fromISO(refused.start, { zone }).toFormat("cccc h:mma").replace(":00", "").replace("AM", "am").replace("PM", "pm")} falls inside a protected time.
            </p>
            {overriding ? (
              <form
                className="mt-4 space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!overrideReason.trim()) return;
                  place(refused.taskId, DateTime.fromISO(refused.start, { zone }), overrideReason);
                }}
              >
                <label className="block text-sm">
                  <span className="font-medium">Why break this boundary?</span>
                  <textarea
                    autoFocus
                    aria-label="Why break this boundary?"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    className="mt-1 min-h-20 w-full rounded-lg border border-line bg-white px-3 py-2 outline-none focus:border-accent"
                    placeholder="It'll show up in your weekly review."
                  />
                </label>
                <div className="flex justify-end gap-3">
                  <button type="button" className="text-sm text-muted hover:text-foreground" onClick={() => setRefused(null)}>
                    Never mind
                  </button>
                  <button
                    type="submit"
                    disabled={!overrideReason.trim() || pending}
                    className="rounded-lg bg-[#8a5a2b] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                  >
                    Place it anyway
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-5 flex justify-end gap-3">
                <button type="button" className="text-sm text-muted hover:text-foreground" onClick={() => setOverriding(true)}>
                  Override
                </button>
                <button
                  type="button"
                  autoFocus
                  onClick={() => setRefused(null)}
                  className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white"
                >
                  Find another time
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}