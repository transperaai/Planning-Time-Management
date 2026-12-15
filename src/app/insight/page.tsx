import type { Metadata } from "next";
import Link from "next/link";
import { DateTime } from "luxon";
import { AppShell } from "@/components/app-shell";
import { getBoundaries } from "@/lib/boundaries";
import { getInsight } from "@/lib/insight";
import { openWorkspace } from "@/lib/open-workspace";
import { formatHours, PROTECTED_KINDS, PROTECTED_LABEL, type InsightPeriod, type InsightRow } from "@/planning-engine";

export const metadata: Metadata = { title: "Insight · Planner" };

// Validated categorical slots 1 and 2 (blue, orange), and a lighter blue step for Projects.
const PLANNED = "#257de0";
const ACTUAL = "#f47230";
const PROJECT = "#84b9f3";

export default async function InsightPage({ searchParams }: PageProps<"/insight">) {
  const workspace = await openWorkspace();
  const { timeZone: zone } = await getBoundaries(workspace.ownerId);
  const params = await searchParams;
  const period: InsightPeriod = params.period === "week" ? "week" : "month";
  const now = DateTime.now().setZone(zone);
  const requested = typeof params.at === "string" ? DateTime.fromISO(params.at, { zone }) : null;
  const at = requested?.isValid ? requested : now;
  const insight = await getInsight(workspace, period, at.toJSDate());
  const start = DateTime.fromJSDate(insight.range.start, { zone });
  const isCurrent = insight.range.start <= now.toJSDate() && now.toJSDate() < insight.range.end;
  const link = (p: InsightPeriod, d: DateTime) => `/insight?period=${p}&at=${d.toISODate()}`;
  const step = period === "week" ? { weeks: 1 } : { months: 1 };
  const title = period === "week" ? `Week of ${start.toFormat("d LLLL")}` : start.toFormat("LLLL yyyy");

  const max = Math.max(1, ...insight.rows.map((r) => r.minutes));
  const work = insight.rows.filter((r) => r.kind === "outcome" || r.kind === "life-admin" || r.kind === "unfiled");
  const workMax = Math.max(1, ...work.flatMap((r) => [r.plannedMinutes, r.actualMinutes]));
  const share = (m: number) => (insight.totalMinutes ? Math.round((m / insight.totalMinutes) * 100) : 0);

  return (
    <AppShell workspace={workspace}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <nav aria-label="Period" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="flex overflow-hidden rounded-lg border border-line">
            {(["week", "month"] as const).map((p) => (
              <Link
                key={p}
                href={link(p, at)}
                aria-current={p === period ? "page" : undefined}
                className={`px-3 py-1.5 ${p === period ? "bg-accent text-white" : "bg-white hover:bg-accent-soft"}`}
              >
                {p === "week" ? "Week" : "Month"}
              </Link>
            ))}
          </span>
          <Link href={link(period, start.minus(step))} className="rounded-lg border border-line bg-white px-3 py-1.5 hover:border-accent">
            ← Previous
          </Link>
          {!isCurrent && (
            <Link href={link(period, start.plus(step))} className="rounded-lg border border-line bg-white px-3 py-1.5 hover:border-accent">
              Next →
            </Link>
          )}
        </nav>
      </div>
      <p className="mt-1 text-muted">Where your hours went. No targets, no scores: just what happened.</p>
      {insight.calendarProblem && (
        <p role="alert" className="mt-3 rounded-lg bg-[#fff4d6] px-3 py-2 text-sm">
          Couldn&apos;t reach Google Calendar just now, so other calendar time isn&apos;t counted.
        </p>
      )}

      <section aria-labelledby="where" className="mt-8">
        <h2 id="where" className="text-lg font-semibold">
          Where the time went
        </h2>
        <p className="mt-1 text-sm text-muted">
          {formatHours(insight.totalMinutes)} in all. Tasks count the actual time you logged, or the time booked when you didn&apos;t log one.
        </p>
        <table className="mt-4 w-full text-sm" aria-label="Hours by area">
          <thead className="sr-only">
            <tr>
              <th>Area</th>
              <th>Hours</th>
            </tr>
          </thead>
          <tbody>
            {insight.rows.map((r) => (
              <AreaRows key={r.key} row={r} max={max} share={share(r.minutes)} />
            ))}
          </tbody>
        </table>
      </section>

      <section aria-labelledby="planned-actual" className="mt-10">
        <h2 id="planned-actual" className="text-lg font-semibold">
          Planned vs actual
        </h2>
        <p className="mt-1 text-sm text-muted">Planned is what you booked, Buffer included. Actual is what you logged when you ticked Tasks done.</p>
        <p className="mt-3 flex gap-4 text-xs text-muted" aria-hidden>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: PLANNED }} />
            Planned
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: ACTUAL }} />
            Actual
          </span>
        </p>
        {work.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No Tasks booked or done in this {period}.</p>
        ) : (
          <table className="mt-2 w-full text-sm" aria-label="Planned vs actual hours">
            <thead className="sr-only">
              <tr>
                <th>Area</th>
                <th>Planned</th>
                <th>Actual</th>
              </tr>
            </thead>
            <tbody>
              {work.map((r) => (
                <tr key={r.key} className="border-b border-line last:border-0">
                  <th scope="row" className="w-48 py-2 pr-3 text-left align-top font-normal">
                    {r.label}
                  </th>
                  <td className="py-2" colSpan={2}>
                    <Bar minutes={r.plannedMinutes} max={workMax} color={PLANNED} label={`Planned ${formatHours(r.plannedMinutes)}`} />
                    <span className="block h-0.5" />
                    <Bar minutes={r.actualMinutes} max={workMax} color={ACTUAL} label={`Actual ${formatHours(r.actualMinutes)}`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section aria-labelledby="minimum-weeks" className="mt-10">
        <h2 id="minimum-weeks" className="text-lg font-semibold">
          Play and Time with Jesus
        </h2>
        {insight.minimumWeeks.play.weeks === 0 ? (
          <p className="mt-1 text-sm text-muted">No finished weeks in this {period} yet.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm" aria-label="Minimums by week">
            {PROTECTED_KINDS.map((kind) => {
              const w = insight.minimumWeeks[kind];
              return (
                <li key={kind}>
                  {PROTECTED_LABEL[kind]}
                  {w.weeks === 1 ? (w.met ? ": minimum met." : ": short of the minimum.") : ` hit its minimum ${w.met} weeks out of ${w.weeks}.`}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </AppShell>
  );
}

function AreaRows({ row, max, share }: { row: InsightRow; max: number; share: number }) {
  return (
    <>
      <tr className={row.projects.length ? "" : "border-b border-line"}>
        <th scope="row" className="w-56 py-2 pr-3 text-left align-middle font-normal">
          {row.label}
        </th>
        <td className="py-2 align-middle" title={`${row.label}: ${formatHours(row.minutes)} (${share}%)`}>
          <Bar minutes={row.minutes} max={max} color={PLANNED} label={formatHours(row.minutes)} />
        </td>
      </tr>
      {row.projects.map((p, i) => (
        <tr key={p.label} className={i === row.projects.length - 1 ? "border-b border-line" : ""} aria-label={`${p.label}, in ${row.label}`}>
          <th scope="row" className="py-1 pr-3 pl-5 text-left align-middle text-xs font-normal text-muted">
            {p.label}
          </th>
          <td className="py-1 align-middle text-xs" title={`${p.label}: ${formatHours(p.minutes)}`}>
            <Bar minutes={p.minutes} max={max} color={PROJECT} label={formatHours(p.minutes)} thin />
          </td>
        </tr>
      ))}
    </>
  );
}

/** A thin horizontal bar from the baseline, rounded at the data end, with its value at the tip. */
function Bar({ minutes, max, color, label, thin = false }: { minutes: number; max: number; color: string; label: string; thin?: boolean }) {
  const pct = (minutes / max) * 85; // leave room for the label at the tip
  return (
    <span className="flex items-center gap-2" title={label}>
      {minutes > 0 && <span className={`inline-block rounded-r ${thin ? "h-2" : "h-4"}`} style={{ width: `${Math.max(0.5, pct)}%`, background: color }} aria-hidden />}
      <span className="whitespace-nowrap tabular-nums text-foreground">{label}</span>
    </span>
  );
}
