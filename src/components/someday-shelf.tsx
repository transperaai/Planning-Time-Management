"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { reactivateOutcomeAction, reactivateProjectAction, reactivateTaskAction } from "@/app/plan/actions";
import type { ActiveOutcome, CapChoice, SomedayShelf } from "@/lib/someday";
import { OutcomeCapDialog } from "./outcome-cap-dialog";

const button = "shrink-0 rounded-lg border border-line bg-white px-3 py-1 text-sm hover:border-accent disabled:opacity-50";

export function SomedayShelfView({ shelf }: { shelf: SomedayShelf }) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [capAsk, setCapAsk] = useState<{ id: string; title: string; cap: number; active: ActiveOutcome[]; message: string | null } | null>(null);
  const empty = !shelf.outcomes.length && !shelf.projects.length && !shelf.tasks.length;

  function bringBackOutcome(id: string, title: string, choice?: CapChoice) {
    setMessage(null);
    startTransition(async () => {
      const result = await reactivateOutcomeAction(id, choice);
      if (result.ok) {
        setCapAsk(null);
        setMessage(`“${title}” is active again.`);
      } else if ("full" in result) {
        setCapAsk({ id, title, ...result.full, message: choice ? "Still one too many. Pick another to park." : null });
      } else if (capAsk) {
        setCapAsk({ ...capAsk, message: result.message });
      } else {
        setMessage(result.message);
      }
    });
  }

  function run(fn: () => Promise<{ ok: boolean; message?: string }>, done: string) {
    setMessage(null);
    startTransition(async () => {
      const result = await fn();
      setMessage(result.ok ? done : (result.message ?? "Something went wrong."));
    });
  }

  if (empty) {
    return (
      <div className="mt-10 rounded-2xl border border-dashed border-line bg-card/60 px-6 py-12 text-center">
        {message && (
          <p role="status" className="mb-4 text-sm text-accent">
            {message}
          </p>
        )}
        <p className="text-lg">Nothing parked.</p>
        <p className="mt-2 text-muted">
          Anything you move to Someday from the <Link href="/plan" className="text-accent hover:underline">Plan</Link> or a Task waits here.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-8 space-y-8">
      {message && (
        <p role="status" className="text-sm text-accent">
          {message}
        </p>
      )}

      {shelf.outcomes.length > 0 && (
        <section aria-labelledby="someday-outcomes">
          <h2 id="someday-outcomes" className="text-lg font-semibold">Outcomes</h2>
          <ul className="mt-3 space-y-2" aria-label="Outcomes on Someday">
            {shelf.outcomes.map((o) => (
              <li key={o.id} className="flex items-start justify-between gap-3 rounded-xl border border-line bg-card px-4 py-3 shadow-card">
                <div className="min-w-0">
                  <p className="font-medium">{o.title}</p>
                  {o.why && <p className="text-sm text-muted italic">{o.why}</p>}
                  {o.projects.length > 0 && <p className="mt-1 text-sm text-muted">With {o.projects.join(", ")}</p>}
                </div>
                <button type="button" className={button} disabled={pending} onClick={() => bringBackOutcome(o.id, o.title)} aria-label={`Bring back ${o.title}`}>
                  Bring back
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {shelf.projects.length > 0 && (
        <section aria-labelledby="someday-projects">
          <h2 id="someday-projects" className="text-lg font-semibold">Projects</h2>
          <ul className="mt-3 space-y-2" aria-label="Projects on Someday">
            {shelf.projects.map((p) => (
              <li key={p.id} className="flex items-start justify-between gap-3 rounded-xl border border-line bg-card px-4 py-3 shadow-card">
                <div className="min-w-0">
                  <p className="font-medium">{p.title}</p>
                  <p className="text-sm text-muted">In {p.home}</p>
                </div>
                <button
                  type="button"
                  className={button}
                  disabled={pending}
                  onClick={() => run(() => reactivateProjectAction(p.id), `“${p.title}” is back on your Plan.`)}
                  aria-label={`Bring back ${p.title}`}
                >
                  Bring back
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {shelf.tasks.length > 0 && (
        <section aria-labelledby="someday-tasks">
          <h2 id="someday-tasks" className="text-lg font-semibold">Tasks</h2>
          <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-card shadow-card" aria-label="Tasks on Someday">
            {shelf.tasks.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <span className="min-w-0">
                  <Link href={`/tasks/${t.id}`} className="hover:text-accent">
                    {t.title}
                  </Link>
                  {t.project && <span className="ml-2 text-sm text-muted">{t.project}</span>}
                </span>
                <button
                  type="button"
                  className={button}
                  disabled={pending}
                  onClick={() => run(() => reactivateTaskAction(t.id), `“${t.title}” is back in your Inbox.`)}
                  aria-label={`Bring back ${t.title}`}
                >
                  Back to Inbox
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {capAsk && (
        <OutcomeCapDialog
          cap={capAsk.cap}
          active={capAsk.active}
          newTitle={capAsk.title}
          offerSomeday={false}
          pending={pending}
          message={capAsk.message}
          onChoose={(choice) => bringBackOutcome(capAsk.id, capAsk.title, choice)}
          onCancel={() => setCapAsk(null)}
        />
      )}
    </div>
  );
}
