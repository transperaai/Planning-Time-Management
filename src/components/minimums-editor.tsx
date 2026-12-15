"use client";

import { useState, useTransition } from "react";
import { saveMinimumsAction } from "@/app/boundaries/actions";
import { MINIMUM_RANGES, minimumProblems, PROTECTED_KINDS, PROTECTED_LABEL, type Minimums } from "@/planning-engine";

const HINT = {
  play: "Fun that isn't work or chores. Loose on purpose: just “Play”.",
  faith: "Prayer, reflection, reading: time with Jesus.",
};

export function MinimumsEditor({ saved }: { saved: Minimums }) {
  const [hours, setHours] = useState({ play: String(saved.play / 60), faith: String(saved.faith / 60) });
  const [note, setNote] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const draft: Minimums = { play: Math.round(Number(hours.play) * 60), faith: Math.round(Number(hours.faith) * 60) };
  const problems = minimumProblems(draft);

  return (
    <section id="minimums" aria-labelledby="minimums-heading" className="mt-12 border-t border-line pt-8">
      <h2 id="minimums-heading" className="text-xl font-semibold">
        Weekly minimums
      </h2>
      <p className="mt-1 text-muted">Protected, not leftovers. Drag these blocks onto the Week; work can&apos;t go on top of them.</p>
      <form
        aria-label="Weekly minimums"
        className="mt-5 max-w-md space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          startTransition(async () => {
            const result = await saveMinimumsAction(draft);
            setNote(result.ok ? "Saved." : result.problems.join(" "));
          });
        }}
      >
        {PROTECTED_KINDS.map((kind) => (
          <label key={kind} className="block">
            <span className="flex items-center justify-between gap-3">
              <span className="font-medium">{PROTECTED_LABEL[kind]}</span>
              <span className="flex items-center gap-1">
                <input
                  aria-label={`${PROTECTED_LABEL[kind]} hours a week`}
                  type="number"
                  inputMode="decimal"
                  min={MINIMUM_RANGES[kind].min / 60}
                  max={MINIMUM_RANGES[kind].max / 60}
                  step={0.25}
                  value={hours[kind]}
                  onChange={(e) => {
                    setHours({ ...hours, [kind]: e.target.value });
                    setNote(null);
                  }}
                  className="w-20 rounded-lg border border-line bg-white px-2 py-1 text-right outline-none focus:border-accent"
                />
                <span aria-hidden>h a week</span>
              </span>
            </span>
            <span className="mt-1 block text-xs text-muted">
              {HINT[kind]} Between {MINIMUM_RANGES[kind].min / 60}h and {MINIMUM_RANGES[kind].max / 60}h.
            </span>
          </label>
        ))}
        {problems.length > 0 && (
          <ul role="alert" className="space-y-1 text-sm text-red-700">
            {problems.map((p) => (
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
