import { DateTime } from "luxon";
import { calendarGatewayFor } from "@/calendar-gateway";
import { DEMO_TIME_ZONE, demoCalendarEvents, demoOutcomes, demoTasks } from "@/demo/seed";
import { planningWeekOf } from "@/planning-engine";

export async function DemoWeek() {
  const now = new Date();
  const gateway = calendarGatewayFor({ demo: true, demoEvents: demoCalendarEvents(now) });
  const week = planningWeekOf(now, DEMO_TIME_ZONE);
  const events = await gateway.listBusy(week);
  const fmt = (d: Date, f: string) => DateTime.fromJSDate(d, { zone: DEMO_TIME_ZONE }).toFormat(f);
  const time = (d: Date) => fmt(d, "h:mma").replace(":00", "").toLowerCase();

  return (
    <div className="mt-8 grid gap-6 md:grid-cols-2">
      <section className="rounded-2xl border border-line bg-card p-5">
        <h2 className="font-semibold">Outcomes</h2>
        <ul className="mt-3 space-y-4">
          {demoOutcomes.map((o) => (
            <li key={o.title}>
              <p className="font-medium">{o.title}</p>
              <p className="text-sm text-muted italic">{o.why}</p>
              <ul className="mt-1 list-disc pl-5 text-sm">
                {o.projects.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-line bg-card p-5">
        <h2 className="font-semibold">This week&apos;s calendar</h2>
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

      <section className="rounded-2xl border border-line bg-card p-5 md:col-span-2">
        <h2 className="font-semibold">Tasks</h2>
        <ul className="mt-3 divide-y divide-line text-sm">
          {demoTasks.map((t) => (
            <li key={t.title} className="flex items-center justify-between gap-3 py-2">
              <span>
                {t.title}
                {t.project && <span className="text-muted"> · {t.project}</span>}
              </span>
              <span className="flex items-center gap-3">
                {t.estimateMinutes && <span className="text-muted">{t.estimateMinutes} min</span>}
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${t.status === "Ready" ? "bg-accent-soft text-accent" : "bg-line text-muted"}`}
                >
                  {t.status}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
