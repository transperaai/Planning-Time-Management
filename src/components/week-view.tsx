"use client";

import { DateTime } from "luxon";
import type { WallKind } from "@/planning-engine";

export type WeekViewData = {
  timeZone: string;
  weekStart: string; // ISO, Monday 00:00 local
  today: string; // ISO date YYYY-MM-DD, local
  dayStartHour: number;
  dayEndHour: number;
  walls: { start: string; end: string; kind: WallKind; label: string }[];
  events: { id: string; title: string; calendarName: string; start: string; end: string }[];
};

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
  const monday = DateTime.fromISO(data.weekStart, { zone });
  const days = Array.from({ length: 7 }, (_, i) => monday.plus({ days: i }));
  const { dayStartHour: from, dayEndHour: to } = data;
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
    <div className="mt-6 overflow-x-auto rounded-2xl border border-line bg-card p-3">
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
            >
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
            </div>
          );
        })}
      </div>
    </div>
  );
}
