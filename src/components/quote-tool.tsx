"use client";

import { useState, useTransition } from "react";
import { getQuoteAction } from "@/app/quote/actions";
import { quoteBreakdown, quoteDateShort, quoteSentence, type Quote } from "@/planning-engine";

export function QuoteTool() {
  const [estimate, setEstimate] = useState("");
  const [startDate, setStartDate] = useState("");
  const [result, setResult] = useState<Quote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();

  function ask(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCopied(false);
    startTransition(async () => {
      const r = await getQuoteAction(estimate, startDate);
      if (r.ok) setResult(r.quote);
      else {
        setResult(null);
        setError(r.message);
      }
    });
  }

  async function copy(sentence: string) {
    try {
      await navigator.clipboard.writeText(sentence);
      setCopied(true);
    } catch {
      setError("Couldn't copy. Select the sentence and copy it yourself.");
    }
  }

  const field = "rounded-lg border border-line bg-white px-3 py-2 outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft";
  return (
    <div className="mt-8 space-y-6">
      <form onSubmit={ask} aria-label="Get a quote" className="flex flex-wrap items-end gap-4">
        <label className="block">
          <span className="text-sm font-medium">Rough estimate</span>
          <input
            aria-label="Rough estimate"
            value={estimate}
            onChange={(e) => setEstimate(e.target.value)}
            placeholder="e.g. 10 hours"
            className={`${field} mt-1 block w-44`}
            autoFocus
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium">
            Start date <span className="font-normal text-muted">(optional)</span>
          </span>
          <input type="date" aria-label="Start date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={`${field} mt-1 block`} />
        </label>
        <button type="submit" disabled={pending || !estimate.trim()} className="rounded-lg bg-accent px-4 py-2 font-medium text-white hover:bg-accent-strong disabled:opacity-50">
          {pending ? "Working it out…" : "Get a quote"}
        </button>
      </form>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      {result && (
        <section aria-label="Quote" className="rounded-2xl border border-line bg-card p-6 shadow-card">
          {result.found ? (
            <>
              <p className="text-2xl font-semibold">Earliest honest date: {quoteDateShort(result.date)}</p>
              <p className="mt-1 text-muted">{quoteBreakdown(result)}.</p>
              <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl bg-background px-4 py-3">
                <p className="flex-1">{quoteSentence(result.date)}</p>
                <button type="button" onClick={() => copy(quoteSentence(result.date))} className="rounded-lg border border-accent px-3 py-1.5 text-sm text-accent hover:bg-accent-soft">
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <p className="mt-3 text-xs text-muted">Nothing was added to your plan or calendar.</p>
            </>
          ) : (
            <p>That doesn&apos;t fit in the next six months alongside what you&apos;ve already promised. Try a smaller piece, or drop something first.</p>
          )}
        </section>
      )}
    </div>
  );
}
