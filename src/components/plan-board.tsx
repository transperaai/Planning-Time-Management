"use client";

import Link from "next/link";
import { createContext, use, useState, useTransition } from "react";
import {
  addOutcomeAction,
  moveProjectTo,
  parkOutcomeAction,
  parkProjectAction,
  saveOutcome,
  saveOutcomeCapAction,
  saveProject,
  type FormResult,
} from "@/app/plan/actions";
import type { ActiveOutcome, CapChoice } from "@/lib/someday";
import { OutcomeCapDialog, ParkConfirmDialog, parkConsequences, usePreview } from "./outcome-cap-dialog";
import { formatEstimate, formatEstimateVsActual } from "@/planning-engine";
import { StatusBadge } from "./status-badge";

type Home = { kind: "outcome"; outcomeId: string } | { kind: "life-admin" };
type Project = { id: string; title: string; why: string; home: Home };
type Outcome = { id: string; title: string; why: string; projects: Project[] };
export type PlanView = { outcomes: Outcome[]; lifeAdmin: Project[] };
export type PlanTask = {
  id: string;
  title: string;
  status: string;
  projectId: string | null;
  estimateMinutes: number | null;
  actualMinutes?: number | null;
  /** Done more than a week ago; folded away. */
  olderDone?: boolean;
};

const TasksContext = createContext<PlanTask[]>([]);

function ProjectTasks({ projectId, projectTitle }: { projectId: string; projectTitle: string }) {
  const tasks = use(TasksContext).filter((t) => t.projectId === projectId);
  if (!tasks.length) return null;
  const current = tasks.filter((t) => !t.olderDone);
  const earlier = tasks.filter((t) => t.olderDone);
  return (
    <>
      {current.length > 0 && (
        <ul className="mt-1 space-y-1" aria-label={`Tasks in ${projectTitle}`}>
          {current.map((t) => (
            <TaskLine key={t.id} t={t} />
          ))}
        </ul>
      )}
      {earlier.length > 0 && (
        <details className="mt-1 text-sm">
          <summary className="cursor-pointer text-muted hover:text-foreground">{earlier.length} done earlier</summary>
          <ul className="mt-1 space-y-1" aria-label={`Done earlier in ${projectTitle}`}>
            {earlier.map((t) => (
              <TaskLine key={t.id} t={t} />
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

function TaskLine({ t }: { t: PlanTask }) {
  return (
    <li className="flex items-center gap-2 text-sm">
      <StatusBadge status={t.status} />
      <Link href={`/tasks/${t.id}`} className="hover:text-accent">
        {t.title}
      </Link>
      {t.status === "done" ? (
        <span className="text-muted">{formatEstimateVsActual(t.estimateMinutes, t.actualMinutes ?? null)}</span>
      ) : (
        t.estimateMinutes && <span className="text-muted">{formatEstimate(t.estimateMinutes)}</span>
      )}
    </li>
  );
}

const homeValue = (home: Home) => (home.kind === "life-admin" ? "life-admin" : `outcome:${home.outcomeId}`);

const input =
  "w-full rounded-lg border border-line bg-white px-3 py-2 outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft";
const primary = "rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50";
const quiet = "text-sm text-muted hover:text-foreground";

/** A small title + Why form, used for creating and editing both Outcomes and Projects. */
function TitleWhyForm(props: {
  label: string;
  titlePlaceholder: string;
  whyPlaceholder: string;
  initial?: { title: string; why: string };
  hidden: Record<string, string>;
  action: (form: FormData) => Promise<FormResult>;
  submitLabel: string;
  onDone: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form
      aria-label={props.label}
      className="space-y-2 rounded-xl border border-line bg-background p-3"
      action={(form) =>
        startTransition(async () => {
          const result = await props.action(form);
          if (result.ok) props.onDone();
          else setError(result.message);
        })
      }
      onKeyDown={(e) => {
        if (e.key === "Escape") props.onDone();
      }}
    >
      {Object.entries(props.hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <input
        name="title"
        aria-label="Title"
        defaultValue={props.initial?.title}
        placeholder={props.titlePlaceholder}
        className={input}
        autoFocus
        required
        maxLength={300}
      />
      <textarea
        name="why"
        aria-label="Why"
        defaultValue={props.initial?.why}
        placeholder={props.whyPlaceholder}
        className={`${input} min-h-16 text-sm`}
        maxLength={2000}
      />
      {error && <p className="text-sm text-red-700">{error}</p>}
      <div className="flex items-center gap-3">
        <button type="submit" className={primary} disabled={pending}>
          {pending ? "Saving…" : props.submitLabel}
        </button>
        <button type="button" className={quiet} onClick={props.onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function MoveProject({ project, outcomes }: { project: Project; outcomes: Outcome[] }) {
  const [pending, startTransition] = useTransition();
  return (
    <select
      aria-label={`Move ${project.title}`}
      value={homeValue(project.home)}
      disabled={pending}
      onChange={(e) => {
        const value = e.target.value;
        startTransition(async () => {
          await moveProjectTo(project.id, value);
        });
      }}
      className="max-w-40 rounded-md border border-transparent bg-transparent py-0.5 text-xs text-muted hover:border-line focus:border-line"
    >
      {outcomes.map((o) => (
        <option key={o.id} value={`outcome:${o.id}`}>
          {o.title}
        </option>
      ))}
      <option value="life-admin">Life admin</option>
    </select>
  );
}

function ProjectRow({ project, outcomes }: { project: Project; outcomes: Outcome[] }) {
  const [editing, setEditing] = useState(false);
  const [parking, setParking] = useState(false);
  const [pending, startTransition] = useTransition();
  const scheduled = use(TasksContext).filter((t) => t.projectId === project.id && t.status === "scheduled").length;
  if (editing) {
    return (
      <li className="py-2">
        <TitleWhyForm
          label={`Edit ${project.title}`}
          titlePlaceholder="Project"
          whyPlaceholder="Why does this matter?"
          initial={project}
          hidden={{ id: project.id }}
          action={saveProject}
          submitLabel="Save"
          onDone={() => setEditing(false)}
        />
      </li>
    );
  }
  return (
    <li className="flex items-start justify-between gap-3 py-2" aria-label={project.title}>
      <div className="min-w-0">
        <p>{project.title}</p>
        {project.why && <p className="text-sm text-muted">{project.why}</p>}
        <ProjectTasks projectId={project.id} projectTitle={project.title} />
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <MoveProject project={project} outcomes={outcomes} />
        <button type="button" className={quiet} onClick={() => setEditing(true)} aria-label={`Edit ${project.title}`}>
          Edit
        </button>
        <button type="button" className={quiet} onClick={() => setParking(true)} aria-label={`Send ${project.title} to Someday`}>
          Someday
        </button>
      </div>
      {parking && (
        <ParkConfirmDialog
          title={project.title}
          consequences={
            scheduled === 0
              ? "Nothing comes off your calendar."
              : `${scheduled} scheduled Task${scheduled === 1 ? "" : "s"} come${scheduled === 1 ? "s" : ""} off your calendar (still Ready, parked with it).`
          }
          pending={pending}
          onCancel={() => setParking(false)}
          onConfirm={() => startTransition(async () => {
            await parkProjectAction(project.id);
            setParking(false);
          })}
        />
      )}
    </li>
  );
}

function ProjectList({ projects, outcomes, home, groupName }: { projects: Project[]; outcomes: Outcome[]; home: Home; groupName: string }) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="mt-3">
      {projects.length > 0 && (
        <ul className="divide-y divide-line border-y border-line" aria-label={`Projects in ${groupName}`}>
          {projects.map((p) => (
            <ProjectRow key={p.id} project={p} outcomes={outcomes} />
          ))}
        </ul>
      )}
      <div className="mt-3">
        {adding ? (
          <TitleWhyForm
            label={`New project in ${groupName}`}
            titlePlaceholder="A concrete goal, e.g. Set up a client pipeline"
            whyPlaceholder="Why this project? (optional)"
            hidden={{ home: homeValue(home) }}
            action={saveProject}
            submitLabel="Add project"
            onDone={() => setAdding(false)}
          />
        ) : (
          <button type="button" className="text-sm text-accent hover:underline" onClick={() => setAdding(true)}>
            + Add project{groupName === "Life admin" ? " to Life admin" : ""}
          </button>
        )}
      </div>
    </div>
  );
}

function OutcomeCard({ outcome, outcomes }: { outcome: Outcome; outcomes: Outcome[] }) {
  const [editing, setEditing] = useState(false);
  const [parking, setParking] = useState(false);
  const [pending, startTransition] = useTransition();
  const preview = usePreview(parking ? outcome.id : null);
  return (
    <section className="rounded-2xl border border-line bg-card p-5 shadow-card" aria-label={outcome.title}>
      {editing ? (
        <TitleWhyForm
          label={`Edit ${outcome.title}`}
          titlePlaceholder="Outcome"
          whyPlaceholder="Why do you care about this?"
          initial={outcome}
          hidden={{ id: outcome.id }}
          action={saveOutcome}
          submitLabel="Save"
          onDone={() => setEditing(false)}
        />
      ) : (
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">{outcome.title}</h2>
            {outcome.why ? (
              <p className="mt-1 text-muted italic">{outcome.why}</p>
            ) : (
              <p className="mt-1 text-sm text-muted">No Why yet. Why does this matter to you?</p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <button type="button" className={quiet} onClick={() => setEditing(true)} aria-label={`Edit ${outcome.title}`}>
              Edit
            </button>
            <button type="button" className={quiet} onClick={() => setParking(true)} aria-label={`Send ${outcome.title} to Someday`}>
              Someday
            </button>
          </div>
        </div>
      )}
      {parking && (
        <ParkConfirmDialog
          title={outcome.title}
          consequences={preview ? parkConsequences(preview) : null}
          pending={pending}
          onCancel={() => setParking(false)}
          onConfirm={() => startTransition(async () => {
            await parkOutcomeAction(outcome.id);
            setParking(false);
          })}
        />
      )}
      <ProjectList
        projects={outcome.projects}
        outcomes={outcomes}
        home={{ kind: "outcome", outcomeId: outcome.id }}
        groupName={outcome.title}
      />
    </section>
  );
}

function OutcomeCapSetting({ cap, active }: { cap: number; active: number }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(cap));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  if (!editing) {
    return (
      <p className="text-sm text-muted">
        {active} of {cap} active Outcomes.{" "}
        <button type="button" className="text-accent hover:underline" onClick={() => setEditing(true)}>
          Change the limit
        </button>
      </p>
    );
  }
  return (
    <form
      aria-label="Active Outcome limit"
      className="flex flex-wrap items-center gap-2 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await saveOutcomeCapAction(Number(value));
          if (result.ok) setEditing(false);
          else setError(result.message);
        });
      }}
    >
      <label className="flex items-center gap-2">
        At most
        <input
          type="number"
          min={1}
          max={10}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-label="Active Outcome limit"
          className="w-16 rounded-lg border border-line bg-white px-2 py-1 text-right"
        />
        active Outcomes
      </label>
      <button type="submit" className={primary} disabled={pending}>
        Save
      </button>
      <button type="button" className={quiet} onClick={() => setEditing(false)}>
        Cancel
      </button>
      {error && <span role="alert" className="text-red-700">{error}</span>}
    </form>
  );
}

export function PlanBoard({ plan, tasks = [], outcomeCap = 3 }: { plan: PlanView; tasks?: PlanTask[]; outcomeCap?: number }) {
  const [addingOutcome, setAddingOutcome] = useState(false);
  const [capAsk, setCapAsk] = useState<{ input: { title: string; why: string }; cap: number; active: ActiveOutcome[]; message: string | null } | null>(null);
  const [deciding, startDeciding] = useTransition();

  async function addOutcome(form: FormData): Promise<FormResult> {
    const input = { title: String(form.get("title") ?? ""), why: String(form.get("why") ?? "") };
    const result = await addOutcomeAction(input);
    if (result.ok) return { ok: true };
    if ("full" in result) {
      setCapAsk({ input, ...result.full, message: null });
      return { ok: true };
    }
    return result;
  }

  function choose(choice: CapChoice) {
    if (!capAsk) return;
    startDeciding(async () => {
      const result = await addOutcomeAction(capAsk.input, choice);
      if (result.ok) setCapAsk(null);
      else if ("full" in result) setCapAsk({ ...capAsk, ...result.full, message: "Still one too many. Pick another to park." });
      else setCapAsk({ ...capAsk, message: result.message });
    });
  }
  return (
    <TasksContext value={tasks}>
    <div className="mt-8 space-y-5">
      <OutcomeCapSetting cap={outcomeCap} active={plan.outcomes.length} />
      {plan.outcomes.map((o) => (
        <OutcomeCard key={o.id} outcome={o} outcomes={plan.outcomes} />
      ))}

      {addingOutcome ? (
        <TitleWhyForm
          label="New Outcome"
          titlePlaceholder="A direction you want to move in, e.g. Get more project work"
          whyPlaceholder="Why does this matter to you?"
          hidden={{}}
          action={addOutcome}
          submitLabel="Add Outcome"
          onDone={() => setAddingOutcome(false)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setAddingOutcome(true)}
          className="w-full rounded-2xl border border-dashed border-line px-5 py-4 text-left text-accent hover:bg-card"
        >
          + New Outcome
        </button>
      )}

      {capAsk && (
        <OutcomeCapDialog
          cap={capAsk.cap}
          active={capAsk.active}
          newTitle={capAsk.input.title}
          offerSomeday
          pending={deciding}
          message={capAsk.message}
          onChoose={choose}
          onCancel={() => setCapAsk(null)}
        />
      )}

      <section className="rounded-2xl border border-line bg-card/60 p-5 shadow-card" aria-label="Life admin">
        <h2 className="text-lg font-semibold">Life admin</h2>
        <p className="mt-1 text-sm text-muted">Things that need doing but don&apos;t serve an Outcome.</p>
        <ProjectList projects={plan.lifeAdmin} outcomes={plan.outcomes} home={{ kind: "life-admin" }} groupName="Life admin" />
      </section>
    </div>
    </TasksContext>
  );
}
