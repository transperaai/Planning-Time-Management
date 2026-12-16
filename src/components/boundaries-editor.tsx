"use client";

import { useState, useTransition } from "react";
import { saveBoundariesAction } from "@/app/boundaries/actions";
import { boundaryProblems, type BoundariesTemplate, type IsoWeekday } from "@/planning-engine";
import { WeekPreview } from "./week-preview";

const DAY_NAMES: [IsoWeekday, string][] = [
  [1, "Mon"],
  [2, "Tue"],
  [3, "Wed"],
  [4, "Thu"],
  [5, "Fri"],
  [6, "Sat"],
  [7, "Sun"],
];

const TIME_FIELDS: { key: "wake" | "workStart" | "workEnd" | "screensOff" | "sleep"; label: string; hint: string }[] = [
  { key: "wake", label: "Wake up", hint: "Nothing gets planned before this." },
  { key: "workStart", label: "Work starts", hint: "" },
  { key: "workEnd", label: "Work ends", hint: "" },
  { key: "screensOff", label: "Screens off", hint: "Evenings for journalling, prayer and reading." },
  { key: "sleep", label: "Bedtime", hint: "" },
];

export function BoundariesEditor({ saved, previewAt }: { saved: BoundariesTemplate; previewAt: string }) {
  const [draft, setDraft] = useState(saved);
  const [lastValid, setLastValid] = useState(saved);
  const [serverProblems, setServerProblems] = useState<string[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const problems = boundaryProblems(draft);
  const preview = problems.length ? lastValid : draft;

  function update(next: BoundariesTemplate) {
    setDraft(next);
    setNote(null);
    setServerProblems([]);
    if (boundaryProblems(next).length === 0) setLastValid(next);
  }

  function toggleDay(day: IsoWeekday) {
    const workDays = draft.workDays.includes(day)
      ? draft.workDays.filter((d) => d !== day)
      : [...draft.workDays, day].sort();
    update({ ...draft, workDays });
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const result = await saveBoundariesAction(draft);
      if (result.ok) setNote("Saved. Your week now follows these Boundaries.");
      else setServerProblems(result.problems);
    });
  }

  const shown = problems.length ? problems : serverProblems;

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[18rem_1fr]">
      <form onSubmit={save} aria-label="Boundaries" className="space-y-5">
        {TIME_FIELDS.map(({ key, label, hint }) => (
          <label key={key} className="block">
            <span className="flex items-center justify-between gap-3">
              <span className="font-medium">{label}</span>
              <input
                type="time"
                step={300}
                value={draft[key]}
                onChange={(e) => update({ ...draft, [key]: e.target.value })}
                className="rounded-lg border border-line bg-white px-2 py-1 outline-none focus:border-accent"
              />
            </span>
            {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
          </label>
        ))}

        <fieldset>
          <legend className="font-medium">Work days</legend>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {DAY_NAMES.map(([day, name]) => {
              const on = draft.workDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleDay(day)}
                  className={`rounded-lg border px-2.5 py-1 text-sm ${on ? "border-accent bg-accent-soft text-accent" : "border-line text-muted"}`}
                >
                  {name}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-muted">Days that aren&apos;t work days are Walls: no work gets planned there.</p>
        </fieldset>

        <p className="text-sm text-muted">Time zone: {draft.timeZone}</p>

        {shown.length > 0 && (
          <ul role="alert" className="space-y-1 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
            {shown.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={pending || problems.length > 0}
            className="rounded-lg bg-accent px-4 py-2 font-medium text-white hover:bg-accent-strong disabled:opacity-50"
          >
            {pending ? "Saving…" : "Save Boundaries"}
          </button>
          {note && (
            <span role="status" className="text-sm text-accent">
              {note}
            </span>
          )}
        </div>
      </form>

      <WeekPreview template={preview} at={new Date(previewAt)} />
    </div>
  );
}
