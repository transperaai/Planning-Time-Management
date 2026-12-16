"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteFromInbox } from "@/app/inbox/actions";
import { finishRitualAction, goToRitualStepAction, inboxToSomedayAction } from "@/app/ritual/actions";
import { RITUAL_STEP_LABEL, RITUAL_STEPS, type RitualStep } from "@/planning-engine";

/** "1 Empty the Inbox · 2 Look back · …", with the steps you can reach as buttons. */
export function RitualStepper({ step, furthest }: { step: RitualStep; furthest: RitualStep }) {
  const [pending, startTransition] = useTransition();
  const reach = RITUAL_STEPS.indexOf(furthest);
  return (
    <ol aria-label="Ritual steps" className="mt-6 grid gap-2 text-sm sm:grid-cols-4">
      {RITUAL_STEPS.map((s, i) => {
        const current = s === step;
        const done = i < RITUAL_STEPS.indexOf(step);
        const reachable = i <= reach && !current;
        const label = (
          <>
            <span className={`mr-2 inline-flex h-5 w-5 items-center justify-center rounded-full text-xs ${current ? "bg-accent text-white" : done ? "bg-[#e3f0e8] text-[#1f4d36]" : "bg-line"}`}>
              {done ? "✓" : i + 1}
            </span>
            {RITUAL_STEP_LABEL[s]}
          </>
        );
        return (
          <li key={s} aria-current={current ? "step" : undefined} className={`rounded-xl border px-3 py-2 ${current ? "border-accent bg-accent-soft" : "border-line bg-card"}`}>
            {reachable ? (
              <button type="button" disabled={pending} onClick={() => startTransition(async () => void (await goToRitualStepAction(s)))} className="text-left hover:text-accent">
                {label}
              </button>
            ) : (
              <span className={i > reach ? "text-muted" : ""}>{label}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Back and Continue (or Finish). Continue says plainly what's still in the way. */
export function RitualNav({ step, blocker }: { step: RitualStep; blocker: string | null }) {
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const i = RITUAL_STEPS.indexOf(step);
  const last = i === RITUAL_STEPS.length - 1;
  const go = (target: RitualStep) =>
    startTransition(async () => {
      const result = await goToRitualStepAction(target);
      setMessage(result.ok ? null : result.message);
      if (result.ok) window.scrollTo({ top: 0 });
    });

  return (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
      {i > 0 ? (
        <button type="button" disabled={pending} onClick={() => go(RITUAL_STEPS[i - 1])} className="rounded-lg border border-line bg-white px-4 py-2 hover:border-accent">
          ← Back
        </button>
      ) : (
        <span />
      )}
      <div className="flex items-center gap-3">
        {(blocker || message) && (
          <p role="status" className="text-sm text-muted">
            {message ?? blocker}
          </p>
        )}
        <button
          type="button"
          disabled={pending || !!blocker}
          onClick={() =>
            last
              ? startTransition(async () => {
                  const result = await finishRitualAction();
                  setMessage(result.ok ? null : result.message);
                  if (result.ok) {
                    window.scrollTo({ top: 0 });
                    router.refresh();
                  }
                })
              : go(RITUAL_STEPS[i + 1])
          }
          className="rounded-lg bg-accent px-4 py-2 font-medium text-white disabled:opacity-50"
        >
          {last ? "Finish the Ritual" : "Continue →"}
        </button>
      </div>
    </div>
  );
}

type Item = { id: string; title: string };

/** One Inbox item at a time: make it a Task, park it, or let it go. */
export function InboxTriage({ items }: { items: Item[] }) {
  const [gone, setGone] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  const left = items.filter((i) => !gone.includes(i.id));
  const item = left[0];

  if (!item) {
    return (
      <div className="mt-6 rounded-2xl border border-dashed border-line bg-card/60 px-6 py-10 text-center">
        <p className="text-lg">Inbox zero.</p>
        <p className="mt-1 text-muted">Nothing rattling around. On to the look back.</p>
      </div>
    );
  }

  const act = (fn: (id: string) => Promise<void>) =>
    startTransition(async () => {
      setGone((g) => [...g, item.id]);
      await fn(item.id);
    });

  return (
    <section aria-label="Inbox item" className="mt-6 rounded-2xl border border-line bg-card px-6 py-6 shadow-card">
      <p className="text-sm text-muted">{left.length === 1 ? "Last one" : `${left.length} to go`}</p>
      <p className="mt-2 text-xl break-words">{item.title}</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Link href={`/tasks/${item.id}?from=ritual`} className="rounded-lg bg-accent px-4 py-2 font-medium text-white">
          Make it a Task
        </Link>
        <button type="button" disabled={pending} onClick={() => act(inboxToSomedayAction)} className="rounded-lg border border-line bg-white px-4 py-2 hover:border-accent">
          Someday
        </button>
        <button type="button" disabled={pending} onClick={() => act(deleteFromInbox)} className="rounded-lg border border-line bg-white px-4 py-2 hover:border-accent">
          Delete
        </button>
      </div>
      <p className="mt-3 text-xs text-muted">Make it a Task opens it to give it a Project, an Estimate and a due date. Come back here when it&apos;s Ready.</p>
    </section>
  );
}
