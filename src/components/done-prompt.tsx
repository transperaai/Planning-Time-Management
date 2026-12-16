"use client";

import { useState, useTransition } from "react";
import { markDoneAction } from "@/app/tasks/actions";
import { formatEstimate, parseEstimate } from "@/planning-engine";

/**
 * "How long did it actually take?", prefilled with the Estimate (without
 * Buffer). Accept, edit or skip: no judgement, just data.
 */
export function DonePrompt(props: {
  taskId: string;
  title: string;
  estimateMinutes: number | null;
  /** When editing an earlier answer. */
  actualMinutes?: number | null;
  onClose: (done: boolean) => void;
}) {
  const initial = props.actualMinutes ?? props.estimateMinutes;
  const [text, setText] = useState(initial ? formatEstimate(initial) : "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const minutes = parseEstimate(text);

  function finish(actual: number | null) {
    setError(null);
    startTransition(async () => {
      const result = await markDoneAction(props.taskId, actual);
      if (result.ok) props.onClose(true);
      else setError(result.message);
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 px-4">
      <form
        role="dialog"
        aria-label="How long did it actually take?"
        className="w-full max-w-sm rounded-2xl border border-line bg-card p-5 shadow-xl"
        onSubmit={(e) => {
          e.preventDefault();
          if (minutes) finish(minutes);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") props.onClose(false);
        }}
      >
        <p className="text-lg font-medium">How long did it actually take?</p>
        <p className="mt-1 text-sm text-muted">
          “{props.title}”{props.estimateMinutes ? `, estimated at ${formatEstimate(props.estimateMinutes)}` : ""}. A rough number is fine.
        </p>
        <input
          autoFocus
          aria-label="Actual time"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          placeholder="e.g. 1h40"
          className="mt-4 w-full rounded-lg border border-line bg-white px-3 py-2 outline-none focus:border-accent"
        />
        {text.trim() && !minutes && <p className="mt-1 text-xs text-red-700">Try something like 1h40, 95m or 2h.</p>}
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="mt-4 flex items-center justify-end gap-3">
          <button type="button" disabled={pending} onClick={() => finish(null)} className="text-sm text-muted hover:text-foreground">
            Skip
          </button>
          <button type="submit" disabled={pending || !minutes} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-strong disabled:opacity-50">
            Done
          </button>
        </div>
      </form>
    </div>
  );
}
