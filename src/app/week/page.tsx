import type { Metadata } from "next";
import Link from "next/link";
import { DateTime } from "luxon";
import { AppShell } from "@/components/app-shell";
import { PretendGooglePanel } from "@/components/pretend-google-panel";
import { HoursLeftBar, MinimumsMeter } from "@/components/week-meters";
import { WeekView } from "@/components/week-view";
import { getBoundaries } from "@/lib/boundaries";
import { openWorkspace } from "@/lib/open-workspace";
import { loadWeek } from "@/lib/week-data";

export const metadata: Metadata = { title: "Week · Planner" };

export default async function WeekPage({ searchParams }: PageProps<"/week">) {
  const workspace = await openWorkspace();
  const { timeZone: zone } = await getBoundaries(workspace.ownerId);
  const { week: weekParam } = await searchParams;
  const requested = typeof weekParam === "string" ? DateTime.fromISO(weekParam, { zone }) : null;
  const at = requested?.isValid ? requested : DateTime.now().setZone(zone);
  const { data, monday, now, blocks, left, progress, calendarProblem } = await loadWeek(workspace, at.toJSDate());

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

