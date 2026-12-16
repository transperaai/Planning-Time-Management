import Link from "next/link";
import { formatHours, PROTECTED_KINDS, PROTECTED_LABEL, type MinimumProgress, type WeekCapacity } from "@/planning-engine";

export function HoursLeftBar({ thisWeek, nextWeek }: { thisWeek: WeekCapacity; nextWeek: WeekCapacity }) {
  const say = (c: WeekCapacity) =>
    c.leftMinutes >= 0 ? `${formatHours(c.leftMinutes)} left` : `full (${formatHours(c.leftMinutes)} over)`;
  const detail = (c: WeekCapacity) =>
    `${formatHours(c.focusMinutes)} of Focus time, less ${formatHours(c.scheduledMinutes)} scheduled and ${formatHours(c.weeklyBufferMinutes)} held back for overruns`;
  return (
    <section aria-label="Hours left" className="flex flex-wrap gap-x-6 gap-y-1 rounded-xl border border-line bg-card px-4 py-2.5 text-sm shadow-card">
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

export function MinimumsMeter({ progress }: { progress: MinimumProgress }) {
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
