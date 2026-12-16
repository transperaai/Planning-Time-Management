"use client";

import { useEffect, useState } from "react";
import { previewParkOutcomeAction } from "@/app/plan/actions";
import type { ActiveOutcome, CapChoice, ParkPreview } from "@/lib/someday";

/** "Its 2 Projects go too, and 1 scheduled Task comes off your calendar." */
export function parkConsequences(p: ParkPreview): string {
  const projects = p.projects === 0 ? "It has no Projects" : `Its ${p.projects} Project${p.projects === 1 ? "" : "s"} go${p.projects === 1 ? "es" : ""} too`;
  const tasks =
    p.scheduledTasks === 0
      ? "nothing comes off your calendar"
      : `${p.scheduledTasks} scheduled Task${p.scheduledTasks === 1 ? "" : "s"} come${p.scheduledTasks === 1 ? "s" : ""} off your calendar (still Ready, parked with ${p.projects === 1 ? "it" : "them"})`;
  return `${projects}, and ${tasks}.`;
}

export function usePreview(outcomeId: string | null) {
  const [preview, setPreview] = useState<{ id: string; value: ParkPreview } | null>(null);
  useEffect(() => {
    if (!outcomeId) return;
    let live = true;
    previewParkOutcomeAction(outcomeId).then((value) => live && setPreview({ id: outcomeId, value }));
    return () => {
      live = false;
    };
  }, [outcomeId]);
  return preview && preview.id === outcomeId ? preview.value : null;
}

/**
 * The cap is reached: something has to step aside. Pick an Outcome to move to
 * Someday, or (when adding) keep the new one on Someday instead.
 */
export function OutcomeCapDialog(props: {
  cap: number;
  active: ActiveOutcome[];
  /** The Outcome being added or brought back. */
  newTitle: string;
  /** Adding offers "keep the new one on Someday"; bringing one back doesn't need to. */
  offerSomeday: boolean;
  pending: boolean;
  message: string | null;
  onChoose: (choice: CapChoice) => void;
  onCancel: () => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const preview = usePreview(picked && picked !== "someday" ? picked : null);
  const n = props.cap;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 px-4">
      <div role="dialog" aria-label="Which Outcome moves to Someday?" className="w-full max-w-md rounded-2xl border border-line bg-card p-5 shadow-xl">
        <p className="text-lg font-medium">
          You have {n} active Outcome{n === 1 ? "" : "s"}. Which one moves to Someday?
        </p>
        <p className="mt-1 text-sm text-muted">Taking on “{props.newTitle}” means something gives. Someday isn&apos;t gone, just parked.</p>
        <fieldset className="mt-4 space-y-2">
          <legend className="sr-only">Move to Someday</legend>
          {props.active.map((o) => (
            <label key={o.id} className="flex items-center gap-2">
              <input type="radio" name="park" checked={picked === o.id} onChange={() => setPicked(o.id)} />
              {o.title}
            </label>
          ))}
          {props.offerSomeday && (
            <label className="flex items-center gap-2">
              <input type="radio" name="park" checked={picked === "someday"} onChange={() => setPicked("someday")} />
              None of them: put “{props.newTitle}” on Someday instead
            </label>
          )}
        </fieldset>
        {picked && picked !== "someday" && (
          <p className="mt-3 text-sm text-muted" aria-live="polite">
            {preview ? parkConsequences(preview) : " "}
          </p>
        )}
        {props.message && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {props.message}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-3">
          <button type="button" className="text-sm text-muted hover:text-foreground" onClick={props.onCancel}>
            Cancel
          </button>
          <button
            type="button"
            disabled={!picked || props.pending}
            onClick={() => props.onChoose(picked === "someday" ? { someday: true } : { park: picked! })}
            className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-strong disabled:opacity-50"
          >
            {picked === "someday" ? "Put it on Someday" : "Move to Someday"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Confirms parking one thing, saying what goes with it. */
export function ParkConfirmDialog(props: {
  title: string;
  consequences: string | null;
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 px-4">
      <div role="dialog" aria-label={`Move ${props.title} to Someday?`} className="w-full max-w-md rounded-2xl border border-line bg-card p-5 shadow-xl">
        <p className="text-lg font-medium">Move “{props.title}” to Someday?</p>
        <p className="mt-1 min-h-5 text-sm text-muted">{props.consequences ?? " "}</p>
        <p className="mt-1 text-sm text-muted">You can bring it back from the Someday page any time.</p>
        <div className="mt-5 flex justify-end gap-3">
          <button type="button" className="text-sm text-muted hover:text-foreground" onClick={props.onCancel}>
            Cancel
          </button>
          <button
            type="button"
            disabled={props.pending}
            onClick={props.onConfirm}
            className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-strong disabled:opacity-50"
          >
            Move to Someday
          </button>
        </div>
      </div>
    </div>
  );
}
