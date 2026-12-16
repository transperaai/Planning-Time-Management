import type { Metadata } from "next";
import Link from "next/link";
import { DateTime } from "luxon";
import { AppShell } from "@/components/app-shell";
import { InboxTriage, RitualNav, RitualStepper } from "@/components/ritual";
import { HoursLeftBar, MinimumsMeter } from "@/components/week-meters";
import { WeekView } from "@/components/week-view";
import { WeeklyReviewBody } from "@/components/weekly-review";
import { BufferSuggestionPanel } from "@/components/buffer-suggestion-panel";
import { getBoundaries } from "@/lib/boundaries";
import { listInbox } from "@/lib/inbox";
import { openWorkspace } from "@/lib/open-workspace";
import { getWeeklyReview } from "@/lib/review";
import { bookedRitualReminder, currentRitual, getRitualReminder, ritualFacts, ritualSummary, type Ritual } from "@/lib/ritual";
import { loadWeek } from "@/lib/week-data";
import type { Workspace } from "@/lib/workspace";
import {
  formatHours,
  furthestRitualStep,
  PROTECTED_KINDS,
  PROTECTED_LABEL,
  RITUAL_STEP_LABEL,
  RITUAL_STEPS,
  ritualStepBlocker,
  ritualWeekFor,
} from "@/planning-engine";
import { startRitualAction } from "./actions";

export const metadata: Metadata = { title: "Friday Ritual · Planner" };

const WEEKDAY = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const clock = (d: DateTime) => d.toFormat(d.minute ? "h:mma" : "ha").toLowerCase();

export default async function RitualPage() {
  const workspace = await openWorkspace();
  const { timeZone: zone } = await getBoundaries(workspace.ownerId);
  const ritual = await currentRitual(workspace.ownerId);
  const week = ritual?.week ?? ritualWeekFor(new Date(), zone);
  const monday = DateTime.fromJSDate(week.start, { zone });
  const wide = !!ritual && !ritual.completedAt && (ritual.step === "protect" || ritual.step === "plan");

  return (
    <AppShell workspace={workspace} wide={wide} ritualNudge={false}>
      <p className="text-sm text-muted">Friday Ritual</p>
      <h1 className="text-3xl font-semibold tracking-tight">Plan the week of {monday.toFormat("d LLLL")}</h1>
      {!ritual ? (
        <Intro workspace={workspace} />
      ) : ritual.completedAt ? (
        <Summary workspace={workspace} ritual={ritual} />
      ) : (
        <Step workspace={workspace} ritual={ritual} />
      )}
    </AppShell>
  );
}

async function Intro({ workspace }: { workspace: Workspace }) {
  const [reminder, booked] = await Promise.all([getRitualReminder(workspace.ownerId), bookedRitualReminder(workspace.ownerId)]);
  const { timeZone: zone } = await getBoundaries(workspace.ownerId);
  const [h, m] = reminder.time.split(":").map(Number);
  const nudge = DateTime.fromObject({ hour: h, minute: m }, { zone });
  return (
    <>
      <p className="mt-2 text-muted">About thirty minutes, four steps. When you&apos;re done, Monday is decided and nothing is rattling around.</p>
      <ol className="mt-6 grid gap-3 sm:grid-cols-2">
        {RITUAL_STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 shadow-card">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">{i + 1}</span>
            {RITUAL_STEP_LABEL[s]}
          </li>
        ))}
      </ol>
      <form action={startRitualAction} className="mt-8">
        <button type="submit" className="rounded-lg bg-accent px-5 py-2.5 font-medium text-white hover:bg-accent-strong">
          Start Ritual
        </button>
      </form>
      <p className="mt-4 text-sm text-muted">
        You&apos;ll get a nudge every {WEEKDAY[reminder.weekday]} at {clock(nudge)}
        {booked ? ", on your Planned calendar" : ""}.{" "}
        <Link href="/boundaries#ritual" className="text-accent hover:underline">
          Change when
        </Link>
      </p>
    </>
  );
}

async function Step({ workspace, ritual }: { workspace: Workspace; ritual: Ritual }) {
  const facts = await ritualFacts(workspace.ownerId, ritual.week);
  const furthest = furthestRitualStep(facts);
  const step = RITUAL_STEPS.indexOf(ritual.step) > RITUAL_STEPS.indexOf(furthest) ? furthest : ritual.step;
  const blocker = ritualStepBlocker(step, facts);

  return (
    <>
      <RitualStepper step={step} furthest={furthest} />
      <section aria-label={RITUAL_STEP_LABEL[step]} className="mt-8">
        <h2 className="text-xl font-semibold">{RITUAL_STEP_LABEL[step]}</h2>
        {step === "inbox" && <InboxStep ownerId={workspace.ownerId} />}
        {step === "review" && <ReviewStep ownerId={workspace.ownerId} />}
        {step === "protect" && <WeekStep workspace={workspace} ritual={ritual} protectOnly />}
        {step === "plan" && <WeekStep workspace={workspace} ritual={ritual} />}
      </section>
      <RitualNav step={step} blocker={blocker} />
    </>
  );
}

async function InboxStep({ ownerId }: { ownerId: string }) {
  const items = (await listInbox(ownerId)).reverse(); // oldest first
  return (
    <>
      <p className="mt-1 text-muted">One at a time, oldest first. Each one becomes a Task, goes to Someday, or goes away.</p>
      <InboxTriage items={items.map((i) => ({ id: i.id, title: i.title }))} />
    </>
  );
}

async function ReviewStep({ ownerId }: { ownerId: string }) {
  const review = await getWeeklyReview(ownerId, new Date());
  return (
    <>
      <p className="mt-1 text-muted">How this week really went. Nothing to fix here; just notice.</p>
      <BufferSuggestionPanel ownerId={ownerId} />
      <WeeklyReviewBody review={review} isThisWeek />
    </>
  );
}

async function WeekStep({ workspace, ritual, protectOnly = false }: { workspace: Workspace; ritual: Ritual; protectOnly?: boolean }) {
  const { data, left, progress, calendarProblem } = await loadWeek(workspace, ritual.week.start);
  return (
    <>
      <p className="mt-1 text-muted">
        {protectOnly
          ? "These go in first, before any work. Drag Play and Time with Jesus onto next week until both are met."
          : "Drag Ready Tasks onto next week. Start with Monday to Wednesday; leave room for what comes up."}
      </p>
      <div className="mt-4">
        {protectOnly ? <MinimumsMeter progress={progress} /> : <HoursLeftBar thisWeek={left.thisWeek} nextWeek={left.nextWeek} />}
      </div>
      {calendarProblem && (
        <p role="alert" className="mt-3 rounded-lg bg-[#fff4d6] px-3 py-2 text-sm">
          Couldn&apos;t reach Google Calendar just now, so your events aren&apos;t shown. Your Boundaries still are.
        </p>
      )}
      <WeekView data={data} panels={{ ready: !protectOnly, protect: protectOnly }} />
    </>
  );
}

async function Summary({ workspace, ritual }: { workspace: Workspace; ritual: Ritual }) {
  const { timeZone: zone } = await getBoundaries(workspace.ownerId);
  const s = await ritualSummary(workspace.ownerId, ritual.week);
  const next = s.nextReminder ? DateTime.fromJSDate(s.nextReminder, { zone }) : null;
  const days =
    s.firstDays.length <= 1 ? (s.firstDays[0] ?? "") : `${s.firstDays.slice(0, -1).join(", ")} and ${s.firstDays.at(-1)}`;
  return (
    <section aria-label="Ritual summary" className="mt-6 rounded-2xl border border-[#7fb397] bg-[#e3f0e8] px-6 py-6 text-[#1f4d36]">
      <p className="text-xl font-semibold">Next week is planned. Close the laptop.</p>
      <ul className="mt-4 space-y-1.5">
        <li>Inbox empty.</li>
        <li>
          {s.tasks === 0
            ? "No Tasks booked yet. That's allowed; it's a quiet week."
            : `${s.tasks === 1 ? "1 Task" : `${s.tasks} Tasks`} booked (${formatHours(s.scheduledMinutes)}) on ${days}.`}
        </li>
        {PROTECTED_KINDS.map((kind) => (
          <li key={kind}>
            {PROTECTED_LABEL[kind]}: {formatHours(s.minimums[kind].minutes)} protected ✓
          </li>
        ))}
      </ul>
      {next && (
        <p className="mt-4 text-sm">
          Next Ritual: {next.toFormat("cccc d LLLL")}, {clock(next)}. It&apos;s on your Planned calendar.
        </p>
      )}
      <p className="mt-4 text-sm">
        <Link href={`/week?week=${DateTime.fromJSDate(ritual.week.start, { zone }).toISODate()}`} className="underline">
          See next week
        </Link>
      </p>
    </section>
  );
}
