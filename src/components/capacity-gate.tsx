"use client";

import { DateTime } from "luxon";
import { useState } from "react";
import type { GateDecision } from "@/lib/gate";
import { bufferedMinutes, formatEstimate, formatHours, parseEstimate, type Gate } from "@/planning-engine";

const friendlyDate = (iso: string) => DateTime.fromISO(iso).toFormat("cccc d LLLL");
const shortDate = (iso: string) => DateTime.fromISO(iso).toFormat("ccc d LLL");

/** The one-line summary: "Needs 3h (with buffer) · Free before due date: 1h 30m". */
export function gateLine(gate: Pick<Gate, "needMinutes" | "freeMinutes">) {
  return `Needs ${formatHours(gate.needMinutes)} (with buffer) · Free before due date: ${formatHours(gate.freeMinutes)}`;
}

type Choice = "drop" | "push" | "shrink";

/**
 * Shown when a Task won't fit before its due date. Nothing is accepted until
 * one way out is picked: drop something, push the date, or shrink the scope.
 */
export function CapacityGate(props: {
  gate: Gate;
  title: string;
  dueDate: string;
  estimateMinutes: number;
  bufferPercent: number;
  message: string | null;
  pending: boolean;
  onDecide: (decision: GateDecision) => void;
  onCancel: () => void;
}) {
  const { gate } = props;
  const [choice, setChoice] = useState<Choice>(gate.dropCandidates.length ? "drop" : gate.hard ? "shrink" : "push");
  const [dropIds, setDropIds] = useState<string[]>([]);
  const [dropTo, setDropTo] = useState<"someday" | "dropped">("someday");
  const [pushTo, setPushTo] = useState(gate.pushTo ?? "");
  const maxFitting = Math.floor(((gate.freeMinutes * 100) / props.bufferPercent) / 5) * 5;
  const [shrinkText, setShrinkText] = useState(maxFitting > 0 && maxFitting < props.estimateMinutes ? formatEstimate(maxFitting) : "");
  const [splitOff, setSplitOff] = useState(true);
  const [splitTitle, setSplitTitle] = useState(`${props.title} (the rest)`);

  const freed = gate.dropCandidates.filter((c) => dropIds.includes(c.id)).reduce((s, c) => s + c.minutes, 0);
  const shrinkMinutes = parseEstimate(shrinkText);
  const shrinkNeed = shrinkMinutes ? bufferedMinutes(shrinkMinutes, props.bufferPercent) : null;

  const tab = (value: Choice, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={choice === value}
      onClick={() => setChoice(value)}
      className={`px-3 py-1.5 ${choice === value ? "bg-accent text-white" : "bg-white hover:bg-accent-soft"}`}
    >
      {label}
    </button>
  );
  const primary = "rounded-lg bg-accent px-4 py-2 font-medium text-white hover:opacity-90 disabled:opacity-50";

  return (
    <section aria-label="Capacity gate" className="rounded-2xl border border-[#e8d49a] bg-[#fff8e6] p-5">
      <h2 className="text-lg font-semibold">This doesn&apos;t fit before {friendlyDate(props.dueDate)}.</h2>
      <p className="mt-1">{gateLine(gate)}</p>
      <p className="mt-1 text-sm text-muted">
        Saying yes anyway means working late. Pick one way to make the week fit instead.
      </p>

      <div role="tablist" aria-label="Ways to make it fit" className="mt-4 inline-flex overflow-hidden rounded-lg border border-line text-sm">
        {tab("drop", "Drop something")}
        {tab("push", "Push the date")}
        {tab("shrink", "Shrink it")}
      </div>

      <div role="tabpanel" className="mt-4 space-y-3">
        {choice === "drop" &&
          (gate.dropCandidates.length === 0 ? (
            <p className="text-sm">Nothing else is planned before then, so there&apos;s nothing to drop.</p>
          ) : (
            <>
              <fieldset>
                <legend className="text-sm font-medium">What can go?</legend>
                <ul className="mt-2 space-y-1.5">
                  {gate.dropCandidates.map((c) => (
                    <li key={c.id}>
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={dropIds.includes(c.id)}
                          onChange={(e) => setDropIds(e.target.checked ? [...dropIds, c.id] : dropIds.filter((id) => id !== c.id))}
                        />
                        <span>
                          {c.title} <span className="text-muted">· {formatHours(c.minutes)} · {c.kind === "scheduled" ? `on ${shortDate(c.date)}` : `due ${shortDate(c.date)}`}</span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </fieldset>
              <div role="radiogroup" aria-label="Move them to" className="flex items-center gap-4 text-sm">
                <span>Move to</span>
                <label className="flex items-center gap-1">
                  <input type="radio" name="drop-to" checked={dropTo === "someday"} onChange={() => setDropTo("someday")} /> Someday
                </label>
                <label className="flex items-center gap-1">
                  <input type="radio" name="drop-to" checked={dropTo === "dropped"} onChange={() => setDropTo("dropped")} /> Dropped
                </label>
              </div>
              <p className="text-sm text-muted">
                Frees {formatHours(freed)} of the {formatHours(gate.shortMinutes)} needed.
              </p>
              <button
                type="button"
                className={primary}
                disabled={props.pending || freed < gate.shortMinutes}
                onClick={() => props.onDecide({ kind: "drop", taskIds: dropIds, to: dropTo })}
              >
                Drop and mark Ready
              </button>
            </>
          ))}

        {choice === "push" &&
          (gate.hard ? (
            <p className="text-sm">This is a hard date, so it can&apos;t move. Drop something or shrink it instead.</p>
          ) : (
            <>
              <label className="block text-sm">
                <span className="font-medium">New due date</span>
                <input
                  type="date"
                  value={pushTo}
                  min={props.dueDate}
                  onChange={(e) => setPushTo(e.target.value)}
                  className="mt-1 block rounded-lg border border-line bg-white px-3 py-2"
                />
              </label>
              <p className="text-sm text-muted">
                {gate.pushTo
                  ? `The earliest date that fits is ${friendlyDate(gate.pushTo)}.`
                  : "Nothing in the next couple of months fits. Try dropping something or shrinking it."}
              </p>
              <button
                type="button"
                className={primary}
                disabled={props.pending || !pushTo || pushTo <= props.dueDate}
                onClick={() => props.onDecide({ kind: "push", dueDate: pushTo })}
              >
                Push and mark Ready
              </button>
            </>
          ))}

        {choice === "shrink" && (
          <>
            <label className="block text-sm">
              <span className="font-medium">Smaller Estimate</span>
              <input
                aria-label="Smaller Estimate"
                value={shrinkText}
                onChange={(e) => setShrinkText(e.target.value)}
                placeholder="e.g. 1h"
                className="mt-1 block w-32 rounded-lg border border-line bg-white px-3 py-2"
              />
            </label>
            <p className="text-sm text-muted">
              {maxFitting > 0 ? `Fits if it's ${formatEstimate(maxFitting)} or less. ` : "There's no free time before then, so shrinking won't be enough. "}
              {shrinkNeed !== null && `That needs ${formatHours(shrinkNeed)} with buffer.`}
            </p>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={splitOff} onChange={(e) => setSplitOff(e.target.checked)} />
              Put the rest in Someday as
            </label>
            {splitOff && (
              <input
                aria-label="Title for the rest"
                value={splitTitle}
                onChange={(e) => setSplitTitle(e.target.value)}
                className="block w-full rounded-lg border border-line bg-white px-3 py-2 text-sm"
              />
            )}
            <button
              type="button"
              className={primary}
              disabled={props.pending || !shrinkMinutes || shrinkMinutes >= props.estimateMinutes || (shrinkNeed ?? Infinity) > gate.freeMinutes}
              onClick={() => props.onDecide({ kind: "shrink", estimateMinutes: shrinkMinutes!, splitTitle: splitOff ? splitTitle : undefined })}
            >
              Shrink and mark Ready
            </button>
          </>
        )}

        {props.message && (
          <p role="alert" className="text-sm text-[#8a4b00]">
            {props.message}
          </p>
        )}
      </div>

      <button type="button" onClick={props.onCancel} className="mt-4 text-sm text-muted hover:text-foreground">
        Not now (leave it un-Ready)
      </button>
    </section>
  );
}
