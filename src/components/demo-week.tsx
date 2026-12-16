import { DateTime } from "luxon";
import { calendarGatewayFor, fakeCalendarState } from "@/calendar-gateway";
import Link from "next/link";
import { DEMO_TIME_ZONE, demoCalendarEvents } from "@/demo/seed";
import { listTasks } from "@/lib/tasks";
import { formatEstimate } from "@/planning-engine";
import { StatusBadge } from "./status-badge";
import { getPlan } from "@/lib/plan";
import { planningWeekOf } from "@/planning-engine";

export async function DemoWeek({ ownerId }: { ownerId: string }) {
  const now = new Date();
  const [{ outcomes, lifeAdmin }, tasks] = await Promise.all([
    getPlan(ownerId),
    listTasks(ownerId, ["ready", "scheduled"]),
  ]);
  const projectTitle = new Map(
    [...outcomes.flatMap((o) => o.projects), ...lifeAdmin].map((p) => [p.id, p.title] as const),
  );
  const gateway = calendarGatewayFor({ demo: true, fake: fakeCalendarState(demoCalendarEvents(now)) });
  const week = planningWeekOf(now, DEMO_TIME_ZONE);
  const events = await gateway.listBusy(week);
  const fmt = (d: Date, f: string) => DateTime.fromJSDate(d, { zone: DEMO_TIME_ZONE }).toFormat(f);
  const time = (d: Date) => fmt(d, "h:mma").replace(":00", "").toLowerCase();

  return (
    <div className="mt-8 grid gap-6 md:grid-cols-2">
      <section className="rounded-2xl border border-line bg-card p-5 shadow-card">
        <h2 className="flex justify-between font-semibold">
          Outcomes
          <Link href="/plan" className="text-sm font-normal text-accent hover:underline">
            Open Plan
          </Link>
        </h2>
        <ul className="mt-3 space-y-4">
          {outcomes.map((o) => (
            <li key={o.title}>
              <p className="font-medium">{o.title}</p>
              <p className="text-sm text-muted italic">{o.why}</p>
              <ul className="mt-1 list-disc pl-5 text-sm">
                {o.projects.map((p) => (
                  <li key={p.id}>{p.title}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-line bg-card p-5 shadow-card">
        <h2 className="flex justify-between font-semibold">
          This week&apos;s calendar
          <Link href="/week" className="text-sm font-normal text-accent hover:underline">
            Open Week
          </Link>
        </h2>
        <p className="text-xs text-muted">
          Week of {fmt(week.start, "d LLLL")} · from the pretend calendar
        </p>
        <ul className="mt-3 divide-y divide-line text-sm">
          {events.map((e) => (
            <li key={e.id} className="flex justify-between gap-3 py-2">
              <span>{e.title}</span>
              <span className="whitespace-nowrap text-muted">
                {fmt(e.start, "ccc")} {time(e.start)}–{time(e.end)}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-line bg-card p-5 md:col-span-2 shadow-card">
        <h2 className="font-semibold">Ready to plan</h2>
        <ul className="mt-3 divide-y divide-line text-sm">
          {tasks.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 py-2">
              <Link href={`/tasks/${t.id}`} className="hover:text-accent">
                {t.title}
                {t.projectId && <span className="text-muted"> · {projectTitle.get(t.projectId)}</span>}
              </Link>
              <span className="flex items-center gap-3">
                {t.estimateMinutes && <span className="text-muted">{formatEstimate(t.estimateMinutes)}</span>}
                <StatusBadge status={t.status} />
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
