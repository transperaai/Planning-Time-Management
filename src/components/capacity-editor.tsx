"use client";

import { useState, useTransition } from "react";
import { saveCapacityAction } from "@/app/boundaries/actions";
import { bufferedMinutes, capacityProblems, formatEstimate, type CapacitySettings } from "@/planning-engine";

/** Buffer, Focus hours and weekly buffer, edited in the units people think in (×, hours, %). */
export function CapacityEditor({ saved }: { saved: CapacitySettings }) {
  const [buffer, setBuffer] = useState((saved.bufferPercent / 100).toFixed(1));
  const [focus, setFocus] = useState(String(saved.focusMinutesPerDay / 60));
  const [weekly, setWeekly] = useState(String(saved.weeklyBufferPercent));
  const [note, setNote] = useState<string | null>(null);
  const [serverProblems, setServerProblems] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  // The Buffer can change from elsewhere (accepting a suggestion): follow it.
  const [seenBuffer, setSeenBuffer] = useState(saved.bufferPercent);
  if (saved.bufferPercent !== seenBuffer) {
    setSeenBuffer(saved.bufferPercent);
    setBuffer((saved.bufferPercent / 100).toFixed(1));
  }

  const draft: CapacitySettings = {
    bufferPercent: Math.round(Number(buffer) * 100),
    focusMinutesPerDay: Math.round(Number(focus) * 60),
    weeklyBufferPercent: Math.round(Number(weekly)),
  };
  const problems = [buffer, focus, weekly].some((v) => v.trim() === "" || !Number.isFinite(Number(v)))
    ? ["Fill in all three with numbers."]
    : capacityProblems(draft);
  const shown = problems.length ? problems : serverProblems;
  const changed = () => {
    setNote(null);
    setServerProblems([]);
  };

  function save(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const result = await saveCapacityAction(draft);
      if (result.ok) setNote("Saved. New blocks and the hours-left count use these now.");
      else setServerProblems(result.problems);
    });
  }

  const field = "w-20 rounded-lg border border-line bg-white px-2 py-1 text-right outline-none focus:border-accent";
  return (
    <section id="capacity" aria-labelledby="capacity-heading" className="mt-12 border-t border-line pt-8">
      <h2 id="capacity-heading" className="text-xl font-semibold">
        Buffer and Focus hours
      </h2>
      <p className="mt-1 text-muted">How much of your time is really plannable. Honest beats hopeful.</p>
      <form onSubmit={save} aria-label="Buffer and Focus hours" className="mt-5 max-w-md space-y-5">
        <label className="block">
          <span className="flex items-center justify-between gap-3">
            <span className="font-medium">Buffer</span>
            <span className="flex items-center gap-1">
              <input aria-label="Buffer" type="number" inputMode="decimal" min={1} max={3} step={0.1} value={buffer} onChange={(e) => (setBuffer(e.target.value), changed())} className={field} />
              <span aria-hidden>×</span>
            </span>
          </span>
          <span className="mt-1 block text-xs text-muted">
            {problems.length === 0
              ? `Every Estimate is padded by this. A 2h Task is booked as ${formatEstimate(bufferedMinutes(120, draft.bufferPercent))}.`
              : "Every Estimate is padded by this, from 1.0× to 3.0×."}
          </span>
        </label>
        <label className="block">
          <span className="flex items-center justify-between gap-3">
            <span className="font-medium">Focus hours per day</span>
            <span className="flex items-center gap-1">
              <input aria-label="Focus hours per day" type="number" inputMode="decimal" min={0.5} max={12} step={0.5} value={focus} onChange={(e) => (setFocus(e.target.value), changed())} className={field} />
              <span aria-hidden>h</span>
            </span>
          </span>
          <span className="mt-1 block text-xs text-muted">The most of a work day that counts as plannable, after meetings. The rest is email and life.</span>
        </label>
        <label className="block">
          <span className="flex items-center justify-between gap-3">
            <span className="font-medium">Weekly buffer</span>
            <span className="flex items-center gap-1">
              <input aria-label="Weekly buffer" type="number" inputMode="numeric" min={0} max={50} step={1} value={weekly} onChange={(e) => (setWeekly(e.target.value), changed())} className={field} />
              <span aria-hidden>%</span>
            </span>
          </span>
          <span className="mt-1 block text-xs text-muted">Held back each week, unscheduled, so overruns have somewhere to go.</span>
        </label>
        {shown.length > 0 && (
          <ul role="alert" className="space-y-1 text-sm text-red-700">
            {shown.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
        <div className="flex items-center gap-3">
          <button type="submit" disabled={pending || problems.length > 0} className="rounded-lg bg-accent px-4 py-2 text-white disabled:opacity-60">
            Save
          </button>
          {note && (
            <p role="status" className="text-sm text-muted">
              {note}
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
