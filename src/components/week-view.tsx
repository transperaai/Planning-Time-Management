"use client";

import { DateTime } from "luxon";
import { useState, useTransition } from "react";
import { DonePrompt } from "./done-prompt";
import { addProtectedAction, moveProtectedAction, placeTaskAction, removeProtectedAction, unscheduleTaskAction } from "@/app/week/actions";
import {
  bufferedMinutes,
  checkPlacement,
  formatBufferedEstimate,
  formatEstimate,
  formatEstimateVsActual,
  PROTECTED_BLOCK_MINUTES,
  PROTECTED_LABEL,
  type BoundariesTemplate,
  type ProtectedKind,
  type WallKind,
} from "@/planning-engine";

export type WeekViewData = {
  timeZone: string;
  weekStart: string; // ISO, Monday 00:00 local
  today: string; // ISO date YYYY-MM-DD, local
  dayStartHour: number;
  dayEndHour: number;
  walls: { start: string; end: string; kind: WallKind; label: string }[];
  events: { id: string; title: string; calendarName: string; start: string; end: string }[];
  blocks: { taskId: string; title: string; start: string; end: string; estimateMinutes: number; done: boolean; actualMinutes: number | null }[];
  readyTasks: { id: string; title: string; estimateMinutes: number }[];
  boundaries: BoundariesTemplate;
  /** Ready Tasks are booked at their Estimate padded by this (150 = 1.5×). */
  bufferPercent: number;
  /** Play and Faith blocks. */
  kept: { id: string; kind: ProtectedKind; start: string; end: string }[];
};

type Pending = { taskId: string; title: string; start: string; reason: string };
const SNAP_MINUTES = 15;
const DRAG_TYPE = "application/x-planner-task";
/** "new:play", "new:faith", or "move:<block id>". */
const PROTECTED_DRAG_TYPE = "application/x-planner-protected";

const KEPT_STYLE: Record<ProtectedKind, string> = {
  play: "border-[#e0a96d] bg-[#fbe6cc] text-[#6b3d0e]",
  faith: "border-[#d6a4b8] bg-[#fbe8ef] text-[#6b2f45]",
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

/** Which side panels to show. The Ritual hides Ready Tasks while you protect Play and Faith. */
export type WeekPanels = { ready: boolean; protect: boolean };

export function WeekView({ data, panels = { ready: true, protect: true } }: { data: WeekViewData; panels?: WeekPanels }) {
  const zone = data.timeZone;
  const { dayStartHour: from, dayEndHour: to } = data;
  const [refused, setRefused] = useState<Pending | null>(null);
  const [overriding, setOverriding] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [dropHint, setDropHint] = useState<{ day: string; hour: number } | null>(null);
  const [givingUp, setGivingUp] = useState<{ id: string; kind: ProtectedKind; when: string } | null>(null);
  const [giveUpReason, setGiveUpReason] = useState("");
  const [ticking, setTicking] = useState<{ taskId: string; title: string; estimateMinutes: number } | null>(null);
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
    const check = checkPlacement(
      data.boundaries,
      { start: start.toJSDate(), end: start.plus({ minutes }).toJSDate() },
      data.kept.map((k) => ({ kind: k.kind, start: new Date(k.start), end: new Date(k.end) })),
    );
    if (!check.allowed) {
      setOverriding(false);
      setOverrideReason("");
      setRefused({ taskId, title: titleOf(taskId), start: start.toISO()!, reason: check.reason });
      return;
    }
    place(taskId, start);
  }

  function dropProtected(value: string, start: DateTime) {
    setMessage(null);
    const iso = start.toUTC().toISO()!;
    startTransition(async () => {
      const result = value.startsWith("new:")
        ? await addProtectedAction(value.slice(4) as ProtectedKind, iso)
        : await moveProtectedAction(value.slice(5), iso);
      if (!result.ok) setMessage("message" in result ? result.message : "Moving it to another week needs a reason.");
    });
  }

  function giveUp() {
    if (!givingUp || !giveUpReason.trim()) return;
    startTransition(async () => {
      const result = await removeProtectedAction(givingUp.id, giveUpReason);
      if (result.ok) {
        setGivingUp(null);
        setGiveUpReason("");
      } else setMessage("message" in result ? result.message : "Add a reason first.");
    });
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

  const feedback = (
    <>
      {message && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {message}
        </p>
      )}
      {pending && <p className="mt-3 text-xs text-muted">Updating your calendar…</p>}
    </>
  );

  return (
    <div className="mt-6 grid gap-4 lg:grid-cols-[14rem_1fr]">
      <div className="space-y-4 lg:self-start">
      {panels.ready && (
      <aside aria-label="Ready to schedule" className="rounded-2xl border border-line bg-card p-3 shadow-card">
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
        {panels.ready && feedback}
      </aside>
      )}
      {panels.protect && (
      <aside aria-label="Protect time" className="rounded-2xl border border-line bg-card p-3 shadow-card">
        <h2 className="text-sm font-semibold">Protect time</h2>
        <p className="text-xs text-muted">Drag onto any time, evenings and weekends too.</p>
        <ul className="mt-3 space-y-2">
          {(["play", "faith"] as const).map((kind) => (
            <li
              key={kind}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(PROTECTED_DRAG_TYPE, `new:${kind}`);
                e.dataTransfer.effectAllowed = "copy";
              }}
              className={`cursor-grab rounded-lg border px-2.5 py-1.5 text-sm active:cursor-grabbing ${KEPT_STYLE[kind]}`}
            >
              <span className="block">{PROTECTED_LABEL[kind]}</span>
              <span className="text-xs opacity-75">{formatEstimate(PROTECTED_BLOCK_MINUTES[kind])}</span>
            </li>
          ))}
        </ul>
        {!panels.ready && feedback}
      </aside>
      )}
      </div>

    <div className="overflow-x-auto rounded-2xl border border-line bg-card p-3 shadow-card">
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
                if (!e.dataTransfer.types.includes(DRAG_TYPE) && !e.dataTransfer.types.includes(PROTECTED_DRAG_TYPE)) return;
                e.preventDefault();
                const slot = slotAt(day, e);
                setDropHint({ day: day.toISODate()!, hour: slot.hour + slot.minute / 60 });
              }}
              onDragLeave={() => setDropHint(null)}
              onDrop={(e) => {
                const taskId = e.dataTransfer.getData(DRAG_TYPE);
                const kept = e.dataTransfer.getData(PROTECTED_DRAG_TYPE);
                setDropHint(null);
                if (kept) {
                  e.preventDefault();
                  dropProtected(kept, slotAt(day, e));
                  return;
                }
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
              {data.kept
                .filter((k) => onDay(k, day))
                .map((k) => {
                  const s = hourOf(k.start, day);
                  const en = hourOf(k.end, day);
                  const label = PROTECTED_LABEL[k.kind];
                  return (
                    <div
                      key={k.id}
                      draggable
                      data-kept={k.kind}
                      aria-label={`${label}, ${clock(k.start)}–${clock(k.end)}`}
                      title={`${label} · protected time. Move it anywhere in the week.`}
                      onDragStart={(e) => {
                        e.dataTransfer.setData(PROTECTED_DRAG_TYPE, `move:${k.id}`);
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      className={`group absolute inset-x-1 z-10 cursor-grab overflow-hidden rounded-md border px-1.5 py-0.5 text-[11px] leading-tight shadow-sm ${KEPT_STYLE[k.kind]}`}
                      style={{ top: (s - from) * HOUR_PX + 1, height: Math.max(18, (en - s) * HOUR_PX - 2) }}
                    >
                      <span className="block truncate pr-4 font-medium">{label}</span>
                      <span className="block truncate opacity-75">
                        {clock(k.start)}–{clock(k.end)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Give up ${label} at ${clock(k.start)}`}
                        title="Give this up"
                        onClick={() => {
                          setGiveUpReason("");
                          setGivingUp({ id: k.id, kind: k.kind, when: `${DateTime.fromISO(k.start, { zone }).toFormat("cccc")} ${clock(k.start)}` });
                        }}
                        className="absolute top-0.5 right-1 hidden text-sm leading-none group-hover:block focus:block"
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              {data.blocks
                .filter((b) => onDay(b, day))
                .map((b) => {
                  const s = hourOf(b.start, day);
                  const en = hourOf(b.end, day);
                  if (b.done) {
                    return (
                      <div
                        key={b.taskId}
                        data-scheduled
                        data-done
                        aria-label={`${b.title}, ${clock(b.start)}–${clock(b.end)}, done`}
                        title={`Done · ${formatEstimateVsActual(b.estimateMinutes, b.actualMinutes)}`}
                        className="absolute inset-x-1 z-10 overflow-hidden rounded-md border border-[#b9d3c2] bg-[#eef5f0] px-1.5 py-0.5 text-[11px] leading-tight text-[#4f6f5c]"
                        style={{ top: (s - from) * HOUR_PX + 1, height: Math.max(18, (en - s) * HOUR_PX - 2) }}
                      >
                        <span className="block truncate font-medium line-through decoration-[#4f6f5c]/40">✓ {b.title}</span>
                        <span className="block truncate opacity-75">{formatEstimateVsActual(b.estimateMinutes, b.actualMinutes)}</span>
                      </div>
                    );
                  }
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
                      <span className="block truncate pr-8 font-medium">{b.title}</span>
                      <span className="block truncate opacity-75">
                        {clock(b.start)}–{clock(b.end)}
                      </span>
                      <span className="absolute top-0.5 right-1 hidden gap-1.5 group-hover:flex group-focus-within:flex">
                        <button
                          type="button"
                          aria-label={`Mark ${b.title} done`}
                          title="Done"
                          onClick={() => setTicking({ taskId: b.taskId, title: b.title, estimateMinutes: b.estimateMinutes })}
                          className="text-sm leading-none"
                        >
                          ✓
                        </button>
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
                          className="text-sm leading-none"
                        >
                          ×
                        </button>
                      </span>
                    </div>
                  );
                })}
            </div>
          );
        })}
      </div>
    </div>

      {ticking && (
        <DonePrompt taskId={ticking.taskId} title={ticking.title} estimateMinutes={ticking.estimateMinutes} onClose={() => setTicking(null)} />
      )}
      {givingUp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 px-4">
          <form
            role="dialog"
            aria-label={`Give up ${PROTECTED_LABEL[givingUp.kind]}?`}
            className="w-full max-w-md rounded-2xl border border-line bg-card p-5 shadow-xl"
            onSubmit={(e) => {
              e.preventDefault();
              giveUp();
            }}
          >
            <p className="text-lg font-medium">Give up {PROTECTED_LABEL[givingUp.kind]} on {givingUp.when}?</p>
            <p className="mt-1 text-sm text-muted">This time is protected on purpose. If it really has to go, say why; it&apos;ll show up in your weekly review.</p>
            <label className="mt-4 block text-sm">
              <span className="font-medium">Why give this up?</span>
              <textarea
                autoFocus
                aria-label="Why give this up?"
                value={giveUpReason}
                onChange={(e) => setGiveUpReason(e.target.value)}
                className="mt-1 min-h-20 w-full rounded-lg border border-line bg-white px-3 py-2 outline-none focus:border-accent"
              />
            </label>
            <div className="mt-4 flex justify-end gap-3">
              <button type="button" className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-strong" onClick={() => setGivingUp(null)}>
                Keep it
              </button>
              <button type="submit" disabled={!giveUpReason.trim() || pending} className="rounded-lg border border-line bg-white px-4 py-2 text-sm hover:border-accent disabled:opacity-50">
                Give it up
              </button>
            </div>
          </form>
        </div>
      )}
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