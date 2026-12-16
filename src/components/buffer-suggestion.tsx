"use client";

import { useState, useTransition } from "react";
import { acceptBufferSuggestionAction, ignoreBufferSuggestionAction } from "@/app/boundaries/actions";

/** "Your Tasks take 1.7× your estimates. Change Buffer from 1.5× to 1.7×?" with Accept and Not now. */
export function BufferSuggestionCard({ sentence, note }: { sentence: string | null; note: string | null }) {
  const [done, setDone] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  if (done) {
    return (
      <p role="status" className="mt-4 rounded-xl border border-line bg-card px-4 py-3 text-sm shadow-card">
        {done}
      </p>
    );
  }
  if (!sentence) return note ? <p className="mt-4 text-sm text-muted">{note}</p> : null;
  return (
    <section aria-label="Buffer suggestion" className="mt-4 rounded-xl border border-[#9cc0e8] bg-[#eef5fd] px-4 py-3 text-sm">
      <p>{sentence}</p>
      <p className="mt-1 text-xs text-muted">Based on your done Tasks, with the odd outlier left out. Only new bookings change.</p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const r = await acceptBufferSuggestionAction();
              setDone(r.ok ? "Buffer updated. New bookings and Quotes use it from now on." : "That suggestion has changed; refresh to see the new one.");
            })
          }
          className="rounded-lg bg-accent px-3 py-1.5 font-medium text-white"
        >
          Change Buffer
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              await ignoreBufferSuggestionAction();
              setDone("Okay, keeping your Buffer. You'll hear about it again only if the numbers move.");
            })
          }
          className="rounded-lg border border-line bg-white px-3 py-1.5 hover:border-accent"
        >
          Not now
        </button>
      </div>
    </section>
  );
}
