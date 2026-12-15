"use client";

import { useState, useTransition } from "react";
import { saveRitualReminderAction } from "@/app/boundaries/actions";
import { ritualReminderProblems, type IsoWeekday, type RitualReminder } from "@/planning-engine";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function RitualReminderEditor({ saved, booked }: { saved: RitualReminder; booked: string | null }) {
  const [draft, setDraft] = useState(saved);
  const [note, setNote] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const problems = ritualReminderProblems(draft);

  return (
    <section id="ritual" aria-labelledby="ritual-heading" className="mt-12 border-t border-line pt-8">
      <h2 id="ritual-heading" className="text-xl font-semibold">
        Friday Ritual
      </h2>
      <p className="mt-1 text-muted">When to nudge you to plan next week. It goes on your Planned calendar so Google reminds you too.</p>
      <form
        aria-label="Ritual reminder"
        className="mt-5 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          startTransition(async () => {
            const result = await saveRitualReminderAction(draft);
            setNote(result.ok ? "Saved. The next nudge is on your Planned calendar." : result.problems.join(" "));
          });
        }}
      >
        <label className="block">
          <span className="block text-sm font-medium">Day</span>
          <select
            value={draft.weekday}
            onChange={(e) => {
              setDraft({ ...draft, weekday: Number(e.target.value) as IsoWeekday });
              setNote(null);
            }}
            className="mt-1 rounded-lg border border-line bg-white px-2 py-1.5 outline-none focus:border-accent"
          >
            {DAYS.map((d, i) => (
              <option key={d} value={i + 1}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="block text-sm font-medium">Time</span>
          <input
            type="time"
            value={draft.time}
            onChange={(e) => {
              setDraft({ ...draft, time: e.target.value });
              setNote(null);
            }}
            className="mt-1 rounded-lg border border-line bg-white px-2 py-1.5 outline-none focus:border-accent"
          />
        </label>
        <button type="submit" disabled={pending || problems.length > 0} className="rounded-lg bg-accent px-4 py-2 font-medium text-white disabled:opacity-50">
          Save
        </button>
      </form>
      {problems.length > 0 && <p className="mt-2 text-sm text-red-700">{problems.join(" ")}</p>}
      {note ? (
        <p role="status" className="mt-2 text-sm text-muted">
          {note}
        </p>
      ) : (
        booked && <p className="mt-2 text-sm text-muted">Next nudge: {booked}.</p>
      )}
    </section>
  );
}
