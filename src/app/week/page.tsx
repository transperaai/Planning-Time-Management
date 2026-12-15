import type { Metadata } from "next";
import Link from "next/link";
import { DateTime } from "luxon";
import { AppShell } from "@/components/app-shell";
import { PretendGooglePanel } from "@/components/pretend-google-panel";
import { WeekView, type WeekViewData } from "@/components/week-view";
import type { BusyBlock } from "@/calendar-gateway";
import { getBoundaries } from "@/lib/boundaries";
import { calendarFor } from "@/lib/calendar";
import { getCapacitySettings } from "@/lib/capacity";
import { hoursLeft } from "@/lib/hours-left";
import { getMinimums, listProtectedBlocks } from "@/lib/protected";
import { listScheduledBlocks } from "@/lib/schedule";
import { listTasks } from "@/lib/tasks";
import { openWorkspace } from "@/lib/open-workspace";
import {
  formatHours,
  minimumProgress,
  planningWeekOf,
  PROTECTED_KINDS,
  PROTECTED_LABEL,
  wallsForWeek,
  type MinimumProgress,
  type WeekCapacity,
} from "@/planning-engine";

export const metadata: Metadata = { title: "Week · Planner" };

const hourOf = (time: string) => Number(time.slice(0, 2)) + Number(time.slice(3, 5)) / 60;

export default async function WeekPage({ searchParams }: PageProps<"/week">) {
  const workspace = await openWorkspace();
  const boundaries = await getBoundaries(workspace.ownerId);
  const zone = boundaries.timeZone;

  const { week: weekParam } = await searchParams;
  const requested = typeof weekParam === "string" ? DateTime.fromISO(weekParam, { zone }) : null;
  const now = DateTime.now().setZone(zone);
  const at = requested?.isValid ? requested : now;
  const week = planningWeekOf(at.toJSDate(), zone);
  const monday = DateTime.fromJSDate(week.start, { zone });

  let events: BusyBlock[] = [];
  let calendarProblem = false;
  try {
    events = await (await calendarFor(workspace, at.toJSDate())).listBusy(week);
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

  const isThisWeek = monday.hasSame(now, "week");
  const link = (d: DateTime) => `/week?week=${d.toISODate()}`;

  return (
    <AppShell workspace={workspace} wide>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">
          Week of {monday.toFormat("d LLLL")}
          {!isThisWeek && <span className="ml-2 text-base font-normal text-muted">{monday.toFormat("yyyy")}</span>}
        </h1>
        <nav aria-label="Weeks" className="flex items-center gap-2 text-sm">
          <Link href={link(monday.minus({ weeks: 1 }))} className="rounded-lg border border-line bg-white px-3 py-1.5 hover:border-accent">
            ← Previous
          </Link>
          <Link
            href="/week"
            aria-disabled={isThisWeek}
            className={`rounded-lg border px-3 py-1.5 ${isThisWeek ? "border-line text-muted" : "border-accent text-accent hover:bg-accent-soft"}`}
          >
            This week
          </Link>
          <Link href={link(monday.plus({ weeks: 1 }))} className="rounded-lg border border-line bg-white px-3 py-1.5 hover:border-accent">
            Next →
          </Link>
        </nav>
      </div>
      <p className="mt-1 text-sm text-muted">
        {workspace.demo ? "Events from the pretend calendar." : "Events from all your Google calendars."} Shaded time is protected;
        hover it to see why. Drag Ready Tasks onto the week; they appear on your Planned calendar.
      </p>
      <div className="mt-4 grid gap-3 md:grid-cols-[1fr_auto]">
        <HoursLeftBar thisWeek={left.thisWeek} nextWeek={left.nextWeek} />
        <MinimumsMeter progress={progress} />
      </div>
      {calendarProblem && (
        <p role="alert" className="mt-3 rounded-lg bg-[#fff4d6] px-3 py-2 text-sm">
          Couldn&apos;t reach Google Calendar just now, so your events aren&apos;t shown. Your Boundaries still are.
        </p>
      )}
      <WeekView data={data} />
      {workspace.demo && (
        <PretendGooglePanel
          blocks={blocks.map((b) => {
            const s = DateTime.fromJSDate(b.start, { zone });
            return { taskId: b.taskId, title: b.title, when: `${s.toFormat("ccc")} ${s.toFormat(s.minute ? "h:mma" : "ha").toLowerCase()}` };
          })}
        />
      )}
    </AppShell>
  );
}

function HoursLeftBar({ thisWeek, nextWeek }: { thisWeek: WeekCapacity; nextWeek: WeekCapacity }) {
  const say = (c: WeekCapacity) =>
    c.leftMinutes >= 0 ? `${formatHours(c.leftMinutes)} left` : `full (${formatHours(c.leftMinutes)} over)`;
  const detail = (c: WeekCapacity) =>
    `${formatHours(c.focusMinutes)} of Focus time, less ${formatHours(c.scheduledMinutes)} scheduled and ${formatHours(c.weeklyBufferMinutes)} held back for overruns`;
  return (
    <section aria-label="Hours left" className="flex flex-wrap gap-x-6 gap-y-1 rounded-xl border border-line bg-card px-4 py-2.5 text-sm">
      <p title={detail(thisWeek)}>
        <span className="font-medium">This week:</span> {say(thisWeek)}
      </p>
      <p title={detail(nextWeek)} className="text-muted">
        <span className="font-medium text-foreground">Next week:</span> {say(nextWeek)}
      </p>
      <Link href="/boundaries#capacity" className="ml-auto text-accent hover:underline">
        Buffer and Focus hours
      </Link>
    </section>
  );
}

function MinimumsMeter({ progress }: { progress: MinimumProgress }) {
  return (
    <section
      aria-label="Weekly minimums"
      data-met={progress.allMet}
      className={`flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border px-4 py-2.5 text-sm ${
        progress.allMet ? "border-[#7fb397] bg-[#e3f0e8] text-[#1f4d36]" : "border-line bg-card"
      }`}
    >
      {PROTECTED_KINDS.map((kind, i) => {
        const p = progress[kind];
        return (
          <p key={kind} className="flex items-center gap-2">
            {i > 0 && <span aria-hidden className="text-muted">·</span>}
            <span className={p.met ? "font-medium" : ""}>
              {PROTECTED_LABEL[kind]} {formatHours(p.minutes)} / {formatHours(p.target)}
            </span>
            {p.met && <span aria-label="met">✓</span>}
          </p>
        );
      })}
    </section>
  );
}
