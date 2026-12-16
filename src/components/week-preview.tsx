"use client";

import { DateTime } from "luxon";
import { wallsForWeek, type BoundariesTemplate, type WallKind } from "@/planning-engine";

const HOUR_PX = 18;
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const WALL_STYLE: Record<WallKind, string> = {
  sleep: "bg-[#c9ccd4]",
  "before-work": "bg-[#e6e3dc]",
  "after-work": "bg-[#e6e3dc]",
  "screens-off": "bg-[#ddd6ea]",
  "day-off": "bg-[#e9e1cf]",
};

/** One week with work time and Walls shaded differently. Hover a Wall to see why it's there. */
export function WeekPreview({ template, at }: { template: BoundariesTemplate; at: Date }) {
  const walls = wallsForWeek(template, at);
  const local = (d: Date) => DateTime.fromJSDate(d, { zone: template.timeZone });

  return (
    <figure aria-label="Week preview" className="rounded-2xl border border-line bg-card p-4 shadow-card">
      <div className="grid grid-cols-[2.5rem_repeat(7,1fr)] gap-1 text-center text-xs text-muted">
        <span />
        {DAYS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-[2.5rem_repeat(7,1fr)] gap-1">
        <div className="relative text-right text-[10px] text-muted" style={{ height: 24 * HOUR_PX }}>
          {[0, 6, 12, 18].map((h) => (
            <span key={h} className="absolute right-1" style={{ top: h * HOUR_PX - 6 }}>
              {h === 0 ? "12am" : h === 12 ? "12pm" : h < 12 ? `${h}am` : `${h - 12}pm`}
            </span>
          ))}
        </div>
        {DAYS.map((name, i) => {
          const dayWalls = walls.filter((w) => local(w.start).weekday === i + 1);
          return (
            <div
              key={name}
              aria-label={name}
              className="relative overflow-hidden rounded-md bg-[#cfe5d7]"
              style={{ height: 24 * HOUR_PX }}
            >
              {dayWalls.map((w) => {
                const s = local(w.start);
                const e = local(w.end);
                const startH = s.hour + s.minute / 60;
                const endH = e.hasSame(s, "day") ? e.hour + e.minute / 60 : 24;
                return (
                  <div
                    key={w.start.toISOString()}
                    title={w.label}
                    data-wall={w.kind}
                    className={`absolute inset-x-0 ${WALL_STYLE[w.kind]} transition-opacity hover:opacity-80`}
                    style={{ top: startH * HOUR_PX, height: (endH - startH) * HOUR_PX }}
                  />
                );
              })}
            </div>
          );
        })}
      </div>
      <figcaption className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <Legend className="bg-[#cfe5d7]" label="Work time" />
        <Legend className={WALL_STYLE["before-work"]} label="Outside work hours" />
        <Legend className={WALL_STYLE["screens-off"]} label="Screens off" />
        <Legend className={WALL_STYLE["day-off"]} label="Day off" />
        <Legend className={WALL_STYLE.sleep} label="Sleep" />
      </figcaption>
    </figure>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`inline-block h-3 w-3 rounded-sm ${className}`} />
      {label}
    </span>
  );
}
