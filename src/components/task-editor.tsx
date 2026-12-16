"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import {
  deleteTaskAction,
  markReadyAction,
  reopenTaskAction,
  saveTaskAction,
  sendToSomedayAction,
  splitTaskAction,
} from "@/app/tasks/actions";
import type { GateDecision } from "@/lib/gate";
import { formatBufferedEstimate, formatEstimate, formatEstimateVsActual, type Gate, MAX_TASK_MINUTES, parseEstimate, readyProblems, suggestSplit } from "@/planning-engine";
import { CapacityGate, gateLine } from "./capacity-gate";
import { DonePrompt } from "./done-prompt";
import { StatusBadge } from "./status-badge";

type Step = { key: string; text: string; done: boolean };
export type ProjectOption = { id: string; title: string; group: string };
export type EditableTask = {
  id: string;
  title: string;
  status: string;
  why: string;
  projectId: string | null;
  estimateMinutes: number | null;
  dueDate: string | null;
  dueKind: "hard" | "soft";
  actualMinutes: number | null;
  steps: { id: string; text: string; done: boolean }[];
};

const field =
  "w-full rounded-lg border border-line bg-white px-3 py-2 outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft";
const quiet = "text-sm text-muted hover:text-foreground";
let keySeq = 0;
const newKey = () => `new-${++keySeq}`;

export function TaskEditor({ task, projects, bufferPercent }: { task: EditableTask; projects: ProjectOption[]; bufferPercent: number }) {
  const [title, setTitle] = useState(task.title);
  const [why, setWhy] = useState(task.why);
  const [projectId, setProjectId] = useState(task.projectId ?? "");
  const [estimateText, setEstimateText] = useState(task.estimateMinutes ? formatEstimate(task.estimateMinutes) : "");
  const [dueDate, setDueDate] = useState(task.dueDate ?? "");
  const [dueKind, setDueKind] = useState(task.dueKind);
  const [steps, setSteps] = useState<Step[]>(task.steps.map((s) => ({ key: s.id, text: s.text, done: s.done })));
  const [newStep, setNewStep] = useState("");
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [askWhy, setAskWhy] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const [gate, setGate] = useState<Gate | null>(null);
  const [gateMessage, setGateMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const estimateMinutes = parseEstimate(estimateText);
  const estimateInvalid = estimateText.trim() !== "" && estimateMinutes === null;
  const problems = readyProblems({ projectId: projectId || null, estimateMinutes });
  const tooBig = problems.some((p) => p.code === "too-big");
  const processed = task.status !== "inbox";
  const canMarkDone = task.status === "ready" || task.status === "scheduled";
  const [ticking, setTicking] = useState(false);

  const input = () => ({
    title,
    why,
    projectId: projectId || null,
    estimateMinutes,
    dueDate: dueDate || null,
    dueKind,
    steps: steps.map((s) => ({ text: s.text, done: s.done })),
  });

  function act(fn: () => Promise<{ ok: boolean; message?: string }>, success: string) {
    setMessage(null);
    startTransition(async () => {
      const result = await fn();
      setMessage(result.ok ? { text: success, error: false } : { text: result.message ?? "Something went wrong.", error: true });
    });
  }

  function markReady(skipWhy = false) {
    if (!why.trim() && !skipWhy) {
      setAskWhy(true);
      document.getElementById("task-why")?.focus();
      return;
    }
    setAskWhy(false);
    setMessage(null);
    startTransition(async () => {
      const result = await markReadyAction(task.id, input());
      if (result.ok) {
        setMessage({ text: result.gate ? `Ready, and it fits. ${gateLine(result.gate)}.` : "Ready. It can go on your calendar now.", error: false });
      } else if ("gate" in result) {
        setGate(result.gate);
        setGateMessage(null);
      } else {
        setMessage({ text: result.message, error: true });
      }
    });
  }

  function decide(decision: GateDecision) {
    setGateMessage(null);
    startTransition(async () => {
      const result = await markReadyAction(task.id, input(), decision);
      if (result.ok) {
        setGate(null);
        if (decision.kind === "push") setDueDate(decision.dueDate);
        if (decision.kind === "shrink") setEstimateText(formatEstimate(decision.estimateMinutes));
        setMessage({ text: "Ready, and the week still fits.", error: false });
      } else if ("gate" in result) {
        setGate(result.gate);
        setGateMessage(result.message ?? null);
      } else {
        setGateMessage(result.message);
      }
    });
  }

  function moveStep(index: number, by: -1 | 1) {
    const next = [...steps];
    const [s] = next.splice(index, 1);
    next.splice(index + by, 0, s);
    setSteps(next);
  }

  function addStep(e: React.FormEvent) {
    e.preventDefault();
    if (!newStep.trim()) return;
    setSteps([...steps, { key: newKey(), text: newStep.trim(), done: false }]);
    setNewStep("");
  }

  const groups = [...new Set(projects.map((p) => p.group))];

  return (
    <div className="mt-6 space-y-6">
      <div className="flex items-start justify-between gap-4">
        <input
          aria-label="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full bg-transparent text-2xl font-semibold tracking-tight outline-none"
          maxLength={300}
        />
        <StatusBadge status={task.status} />
      </div>
      {task.status === "done" && (
        <p className="-mt-3 flex flex-wrap items-center gap-3 text-sm">
          <span aria-label="Estimate and actual time">{formatEstimateVsActual(task.estimateMinutes, task.actualMinutes) || "Done"}</span>
          <button type="button" className="text-accent hover:underline" onClick={() => setTicking(true)}>
            {task.actualMinutes ? "Change actual time" : "Add actual time"}
          </button>
          <button
            type="button"
            className={quiet}
            onClick={() => startTransition(async () => {
              await reopenTaskAction(task.id);
            })}
          >
            Not done yet
          </button>
        </p>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium">Project</span>
          <select aria-label="Project" value={projectId} onChange={(e) => setProjectId(e.target.value)} className={`${field} mt-1`}>
            <option value="">Choose a Project…</option>
            {groups.map((g) => (
              <optgroup key={g} label={g}>
                {projects
                  .filter((p) => p.group === g)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
          {projects.length === 0 && (
            <span className="mt-1 block text-xs text-muted">
              No Projects yet. <Link href="/plan" className="text-accent hover:underline">Add one on the Plan page.</Link>
            </span>
          )}
        </label>

        <label className="block">
          <span className="text-sm font-medium">Estimate</span>
          <input
            aria-label="Estimate"
            value={estimateText}
            onChange={(e) => setEstimateText(e.target.value)}
            placeholder="e.g. 45m or 1.5h"
            className={`${field} mt-1`}
          />
          <span className={`mt-1 block text-xs ${estimateInvalid ? "text-red-700" : "text-muted"}`}>
            {estimateInvalid
              ? "Try something like 45m, 1h or 1h30."
              : estimateMinutes
                ? `${formatBufferedEstimate(estimateMinutes, bufferPercent)}. Keep Tasks to 3 hours or less.`
                : "Keep Tasks to 3 hours or less."}
          </span>
        </label>

        <div className="block">
          <label htmlFor="task-due" className="text-sm font-medium">
            Due date <span className="font-normal text-muted">(optional)</span>
          </label>
          <div className="mt-1 flex items-center gap-2">
            <input id="task-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={`${field} min-w-0`} />
            <div role="radiogroup" aria-label="Hard or soft" className="flex shrink-0 overflow-hidden rounded-lg border border-line text-sm">
              {(["hard", "soft"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={dueKind === k}
                  onClick={() => setDueKind(k)}
                  className={`px-3 py-2 capitalize ${dueKind === k ? "bg-accent text-white" : "bg-white text-muted"}`}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
          <span className="mt-1 block text-xs text-muted">Hard means it truly can&apos;t move.</span>
        </div>

        <label className="block md:row-span-1">
          <span className="text-sm font-medium">Why</span>
          <textarea
            id="task-why"
            aria-label="Why"
            value={why}
            onChange={(e) => {
              setWhy(e.target.value);
              setAskWhy(false);
            }}
            placeholder="Why does this matter?"
            className={`${field} mt-1 min-h-20 text-sm ${askWhy ? "border-accent ring-2 ring-accent-soft" : ""}`}
            maxLength={2000}
          />
        </label>
      </div>

      <section aria-label="Steps">
        <h2 className="text-sm font-medium">Steps</h2>
        {steps.length > 0 && (
          <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-card shadow-card">
            {steps.map((s, i) => (
              <li key={s.key} className="flex items-center gap-3 px-3 py-2">
                <input
                  type="checkbox"
                  aria-label={`Done: ${s.text}`}
                  checked={s.done}
                  onChange={(e) => setSteps(steps.map((x) => (x.key === s.key ? { ...x, done: e.target.checked } : x)))}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
                <span className={`flex-1 ${s.done ? "text-muted line-through" : ""}`}>{s.text}</span>
                <button type="button" aria-label={`Move up: ${s.text}`} disabled={i === 0} onClick={() => moveStep(i, -1)} className={`${quiet} disabled:opacity-30`}>
                  ↑
                </button>
                <button type="button" aria-label={`Move down: ${s.text}`} disabled={i === steps.length - 1} onClick={() => moveStep(i, 1)} className={`${quiet} disabled:opacity-30`}>
                  ↓
                </button>
                <button type="button" aria-label={`Remove: ${s.text}`} onClick={() => setSteps(steps.filter((x) => x.key !== s.key))} className={quiet}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={addStep} className="mt-2 flex gap-2">
          <input
            aria-label="New step"
            value={newStep}
            onChange={(e) => setNewStep(e.target.value)}
            placeholder="Add a step and press Enter"
            className={field}
            maxLength={300}
          />
        </form>
      </section>

      {splitting && estimateMinutes && (
        <SplitPanel
          title={title}
          estimateMinutes={estimateMinutes}
          onCancel={() => setSplitting(false)}
          onSplit={(parts) =>
            startTransition(async () => {
              // Save other edits first so nothing typed is lost, then split.
              const saved = await saveTaskAction(task.id, input());
              const result = saved.ok ? await splitTaskAction(task.id, parts) : saved;
              if (result.ok) {
                setSplitting(false);
                setTitle(parts[0].title);
                setEstimateText(formatEstimate(parts[0].estimateMinutes));
                setMessage({ text: `Split into ${parts.length} Tasks. The others are waiting in your Inbox.`, error: false });
              } else {
                setMessage({ text: result.message, error: true });
              }
            })
          }
        />
      )}

      <div className="space-y-3 border-t border-line pt-5">
        {tooBig && !splitting && (
          <p className="flex flex-wrap items-center gap-3 text-sm">
            <span>Split this into Tasks of 3 hours or less.</span>
            <button type="button" onClick={() => setSplitting(true)} className="rounded-lg border border-accent px-3 py-1 text-accent hover:bg-accent-soft">
              Split
            </button>
          </p>
        )}
        {askWhy && (
          <p className="text-sm">
            Why are you doing this? A sentence helps you check it matters.{" "}
            <button type="button" className="text-accent hover:underline" onClick={() => markReady(true)}>
              Mark Ready without a Why
            </button>
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {!processed && (
            <button
              type="button"
              disabled={pending || problems.length > 0 || estimateInvalid}
              onClick={() => markReady()}
              title={problems.map((p) => p.message).join(" · ")}
              className="rounded-lg bg-accent px-4 py-2 font-medium text-white hover:bg-accent-strong disabled:opacity-50"
            >
              Mark Ready
            </button>
          )}
          {canMarkDone && (
            <button
              type="button"
              disabled={pending}
              onClick={() => setTicking(true)}
              className="rounded-lg bg-accent px-4 py-2 font-medium text-white hover:bg-accent-strong disabled:opacity-50"
            >
              Mark done
            </button>
          )}
          <button
            type="button"
            disabled={pending || estimateInvalid}
            onClick={() => act(() => saveTaskAction(task.id, input()), "Saved.")}
            className="rounded-lg border border-line bg-white px-4 py-2 hover:border-accent disabled:opacity-50"
          >
            Save
          </button>
          {!processed && problems.length > 0 && !tooBig && (
            <span className="text-sm text-muted">To mark Ready: {problems.map((p) => p.message.toLowerCase()).join(" and ")}.</span>
          )}
          <span className="flex-1" />
          <button type="button" onClick={() => startTransition(() => sendToSomedayAction(task.id))} className={quiet}>
            Someday
          </button>
          <button type="button" onClick={() => startTransition(() => deleteTaskAction(task.id))} className="text-sm text-red-700 hover:underline">
            Delete
          </button>
        </div>
        {ticking && (
          <DonePrompt
            taskId={task.id}
            title={title}
            estimateMinutes={task.estimateMinutes}
            actualMinutes={task.actualMinutes}
            onClose={(done) => {
              setTicking(false);
              if (done) setMessage({ text: "Done. Logged for your weekly review.", error: false });
            }}
          />
        )}
        {gate && estimateMinutes && dueDate && (
          <CapacityGate
            gate={gate}
            title={title}
            dueDate={dueDate}
            estimateMinutes={estimateMinutes}
            bufferPercent={bufferPercent}
            message={gateMessage}
            pending={pending}
            onDecide={decide}
            onCancel={() => setGate(null)}
          />
        )}
        {message && (
          <p role="status" className={`text-sm ${message.error ? "text-red-700" : "text-accent"}`}>
            {message.text}
          </p>
        )}
      </div>
    </div>
  );
}

function SplitPanel(props: {
  title: string;
  estimateMinutes: number;
  onCancel: () => void;
  onSplit: (parts: { title: string; estimateMinutes: number }[]) => void;
}) {
  const [parts, setParts] = useState(() =>
    suggestSplit(props.title, props.estimateMinutes).map((p) => ({ key: newKey(), title: p.title, estimate: formatEstimate(p.estimateMinutes) })),
  );
  const parsed = parts.map((p) => ({ title: p.title.trim(), estimateMinutes: parseEstimate(p.estimate) }));
  const valid = parsed.length >= 2 && parsed.every((p) => p.title && p.estimateMinutes && p.estimateMinutes <= MAX_TASK_MINUTES);
  const total = parsed.reduce((s, p) => s + (p.estimateMinutes ?? 0), 0);

  return (
    <section aria-label="Split into Tasks" className="rounded-2xl border border-accent bg-accent-soft/40 p-4">
      <h2 className="font-medium">Split into smaller Tasks</h2>
      <p className="text-sm text-muted">Each one 3 hours or less, in the same Project. Rename them to say what each chunk really is.</p>
      <ul className="mt-3 space-y-2">
        {parts.map((p, i) => (
          <li key={p.key} className="flex gap-2">
            <input
              aria-label={`Part ${i + 1} title`}
              value={p.title}
              onChange={(e) => setParts(parts.map((x) => (x.key === p.key ? { ...x, title: e.target.value } : x)))}
              className={field}
            />
            <input
              aria-label={`Part ${i + 1} estimate`}
              value={p.estimate}
              onChange={(e) => setParts(parts.map((x) => (x.key === p.key ? { ...x, estimate: e.target.value } : x)))}
              className="w-24 shrink-0 rounded-lg border border-line bg-white px-3 py-2 outline-none focus:border-accent"
            />
            <button type="button" aria-label={`Remove part ${i + 1}`} disabled={parts.length <= 2} onClick={() => setParts(parts.filter((x) => x.key !== p.key))} className={`${quiet} disabled:opacity-30`}>
              ×
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" className="text-sm text-accent hover:underline" onClick={() => setParts([...parts, { key: newKey(), title: `${props.title} (part ${parts.length + 1})`, estimate: "1h" }])}>
          + Add a part
        </button>
        <span className="text-sm text-muted">Total {formatEstimate(total)}</span>
        <span className="flex-1" />
        <button type="button" className={quiet} onClick={props.onCancel}>
          Cancel
        </button>
        <button
          type="button"
          disabled={!valid}
          onClick={() => props.onSplit(parsed.map((p) => ({ title: p.title, estimateMinutes: p.estimateMinutes! })))}
          className="rounded-lg bg-accent px-4 py-2 font-medium text-white hover:bg-accent-strong disabled:opacity-50"
        >
          Split into {parts.length} Tasks
        </button>
      </div>
    </section>
  );
}
