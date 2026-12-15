import type { Metadata } from "next";
import Link from "next/link";
import { DateTime } from "luxon";
import { AppShell } from "@/components/app-shell";
import { getBoundaries } from "@/lib/boundaries";
import { openWorkspace } from "@/lib/open-workspace";
import { getWeeklyReview } from "@/lib/review";
import { formatDifference, formatEstimate, formatHours, planningWeekOf, PROTECTED_KINDS, PROTECTED_LABEL, ratioSentence } from "@/planning-engine";

export const metadata: Metadata = { title: "Weekly review · Planner" };

const DECISION_LABEL = { drop: "Dropped", push: "Pushed", shrink: "Shrunk" } as const;

export default async function ReviewPage({ searchParams }: PageProps<"/review">) {
  const workspace = await openWorkspace();
  const { timeZone: zone } = await getBoundaries(workspace.ownerId);
  const { week: weekParam } = await searchParams;
  const now = DateTime.now().setZone(zone);
  const requested = typeof weekParam === "string" ? DateTime.fromISO(weekParam, { zone }) : null;
  const at = requested?.isValid ? requested : now;
  const monday = DateTime.fromJSDate(planningWeekOf(at.toJSDate(), zone).start, { zone });
  const isThisWeek = monday.hasSame(now, "week");
  const review = await getWeeklyReview(workspace.ownerId, monday.toJSDate());
  const link = (d: DateTime) => `/review?week=${d.toISODate()}`;
  const when = (d: Date) => DateTime.fromJSDate(d, { zone }).toFormat("ccc h:mma").replace(":00", "").replace("AM", "am").replace("PM", "pm");
  const { estimates, overrides, decisions, minimums } = review;
  const signals = overrides.filter((o) => o.resourcingSignal).length;

  return (
    <AppShell workspace={workspace}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">
          {isThisWeek ? "This week" : `Week of ${monday.toFormat("d LLLL")}`}
          {!monday.hasSame(now, "year") && <span className="ml-2 text-base font-normal text-muted">{monday.toFormat("yyyy")}</span>}
        </h1>
        <nav aria-label="Weeks" className="flex items-center gap-2 text-sm">
          <Link href={link(monday.minus({ weeks: 1 }))} className="rounded-lg border border-line bg-white px-3 py-1.5 hover:border-accent">
            ← Previous
          </Link>
          {!isThisWeek && (
            <Link href="/review" className="rounded-lg border border-accent px-3 py-1.5 text-accent hover:bg-accent-soft">
              This week
            </Link>
          )}
          {!isThisWeek && (
            <Link href={link(monday.plus({ weeks: 1 }))} className="rounded-lg border border-line bg-white px-3 py-1.5 hover:border-accent">
              Next →
            </Link>
          )}
        </nav>
      </div>
      <p className="mt-1 text-muted">A mirror, not a report card. What happened, in your own words.</p>

      <section aria-labelledby="estimates" className="mt-8">
        <h2 id="estimates" className="text-lg font-semibold">Estimates vs actuals</h2>
        <p className="mt-1">{ratioSentence(estimates.ratio)}</p>
        {estimates.rows.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Nothing ticked done this week.</p>
        ) : (
          <table className="mt-3 w-full text-sm">
            <thead className="text-left text-muted">
              <tr>
                <th className="py-1 font-normal">Task</th>
                <th className="py-1 text-right font-normal">Estimate</th>
                <th className="py-1 text-right font-normal">Actual</th>
                <th className="py-1 text-right font-normal">Difference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line border-y border-line">
              {estimates.rows.map((r) => (
                <tr key={r.id}>
                  <td className="py-1.5">
                    <Link href={`/tasks/${r.id}`} className="hover:text-accent">
                      {r.title}
                    </Link>
                  </td>
                  <td className="py-1.5 text-right">{r.estimateMinutes ? formatEstimate(r.estimateMinutes) : "–"}</td>
                  <td className="py-1.5 text-right">{r.actualMinutes ? formatEstimate(r.actualMinutes) : "not logged"}</td>
                  <td className="py-1.5 text-right text-muted">{r.differenceMinutes === null ? "" : formatDifference(r.differenceMinutes)}</td>
                </tr>
              ))}
            </tbody>
            {estimates.ratio !== null && (
              <tfoot>
                <tr className="font-medium">
                  <td className="py-1.5">Total</td>
                  <td className="py-1.5 text-right">{formatHours(estimates.estimateMinutes)}</td>
                  <td className="py-1.5 text-right">{formatHours(estimates.actualMinutes)}</td>
                  <td className="py-1.5 text-right">{estimates.ratio.toFixed(1)}×</td>
                </tr>
              </tfoot>
            )}
          </table>
        )}
      </section>

      <section aria-labelledby="overrides" className="mt-10">
        <h2 id="overrides" className="text-lg font-semibold">Overrides</h2>
        {overrides.length === 0 ? (
          <p className="mt-1 text-sm text-muted">No boundaries broken this week.</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-muted">
              {overrides.length} this week
              {signals > 0 && `, ${signals} on a weekend. Weekend work is a Resourcing signal: a sign there may be more work than time.`}
            </p>
            <ul className="mt-3 space-y-2" aria-label="Overrides this week">
              {overrides.map((o) => (
                <li key={o.id} className="rounded-xl border border-line bg-card px-4 py-3">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{o.title}</span>
                    <span className="text-sm text-muted">
                      {when(o.start)} · {o.wallLabel}
                    </span>
                    {o.resourcingSignal && (
                      <span className="rounded-full bg-[#fde9d2] px-2 py-0.5 text-xs text-[#8a4b00]">Resourcing signal</span>
                    )}
                  </p>
                  <p className="mt-1 italic">“{o.reason}”</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section aria-labelledby="decisions" className="mt-10">
        <h2 id="decisions" className="text-lg font-semibold">What gave way</h2>
        {decisions.length === 0 ? (
          <p className="mt-1 text-sm text-muted">The Capacity gate didn&apos;t need to ask this week.</p>
        ) : (
          <ul className="mt-3 space-y-2" aria-label="Capacity decisions this week">
            {decisions.map((d) => (
              <li key={d.id} className="text-sm">
                <span className="mr-2 rounded-full bg-line px-2 py-0.5 text-xs">{DECISION_LABEL[d.kind]}</span>
                To fit <span className="font-medium">{d.taskTitle}</span>: {d.detail}.
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="minimums" className="mt-10">
        <h2 id="minimums" className="text-lg font-semibold">Play and Time with Jesus</h2>
        <ul className="mt-3 space-y-1" aria-label="Weekly minimums">
          {PROTECTED_KINDS.map((kind) => {
            const p = minimums[kind];
            return (
              <li key={kind} className="text-sm">
                <span className={`mr-2 rounded-full px-2 py-0.5 text-xs ${p.met ? "bg-[#e3f0e8] text-[#1f4d36]" : "bg-[#fff4d6] text-[#7a5a00]"}`}>
                  {p.met ? "Met" : isThisWeek ? "Not yet" : "Fell short"}
                </span>
                {PROTECTED_LABEL[kind]}: {formatHours(p.minutes)} of {formatHours(p.target)}
              </li>
            );
          })}
        </ul>
      </section>
    </AppShell>
  );
}
