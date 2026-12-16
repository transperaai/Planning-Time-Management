import type { Metadata } from "next";
import Link from "next/link";
import { DateTime } from "luxon";
import { AppShell } from "@/components/app-shell";
import { getBoundaries } from "@/lib/boundaries";
import { openWorkspace } from "@/lib/open-workspace";
import { getWeeklyReview } from "@/lib/review";
import { planningWeekOf } from "@/planning-engine";
import { WeeklyReviewBody } from "@/components/weekly-review";
import { BufferSuggestionPanel } from "@/components/buffer-suggestion-panel";

export const metadata: Metadata = { title: "Weekly review · Planner" };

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

      <BufferSuggestionPanel ownerId={workspace.ownerId} />
      <WeeklyReviewBody review={review} isThisWeek={isThisWeek} />
    </AppShell>
  );
}
