/** Tasks longer than this must be split before they can be Ready. */
export const MAX_TASK_MINUTES = 180;

/**
 * Reads a rough estimate typed by a person: "45", "45m", "1.5h", "1h30", "2 hours", "1:15".
 * Returns whole minutes, or null if it isn't a positive duration.
 */
export function parseEstimate(raw: string): number | null {
  const text = raw.trim().toLowerCase().replace(/\s+/g, " ");
  if (!text) return null;
  let minutes: number | null = null;

  const clock = /^(\d+):([0-5]\d)$/.exec(text);
  const plain = /^(\d+(?:\.\d+)?) ?(m|min|mins|minutes?)?$/.exec(text);
  const hours = /^(\d+(?:\.\d+)?) ?(h|hr|hrs|hours?)(?: ?(\d+) ?(m|min|mins|minutes?)?)?$/.exec(text);

  if (clock) minutes = Number(clock[1]) * 60 + Number(clock[2]);
  else if (plain) minutes = Number(plain[1]);
  else if (hours) {
    const extra = hours[3] ? Number(hours[3]) : 0;
    if (extra >= 60) return null;
    minutes = Number(hours[1]) * 60 + extra;
  }
  if (minutes === null || !Number.isFinite(minutes)) return null;
  minutes = Math.round(minutes);
  return minutes > 0 ? minutes : null;
}

export function formatEstimate(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export type ReadyProblem = { code: "needs-project" | "needs-estimate" | "too-big"; message: string };

/** What stops a Task being marked Ready. Empty means it can be. */
export function readyProblems(t: { projectId: string | null; estimateMinutes: number | null }): ReadyProblem[] {
  const problems: ReadyProblem[] = [];
  if (!t.projectId) problems.push({ code: "needs-project", message: "Pick a Project" });
  if (!t.estimateMinutes) problems.push({ code: "needs-estimate", message: "Add an Estimate" });
  else if (t.estimateMinutes > MAX_TASK_MINUTES) {
    problems.push({ code: "too-big", message: "Split this into Tasks of 3 hours or less" });
  }
  return problems;
}

/** A sensible first suggestion for splitting a big Task: as few chunks as possible, in quarter hours. */
export function suggestSplit(title: string, estimateMinutes: number): { title: string; estimateMinutes: number }[] {
  const count = Math.ceil(estimateMinutes / MAX_TASK_MINUTES);
  const quarters = Math.floor(estimateMinutes / 15);
  const remainder = estimateMinutes - quarters * 15;
  const base = Math.floor(quarters / count);
  const extra = quarters % count;
  return Array.from({ length: count }, (_, i) => {
    let minutes = (base + (i < extra ? 1 : 0)) * 15;
    if (i === count - 1) minutes += remainder;
    return { title: `${title} (part ${i + 1})`, estimateMinutes: minutes };
  });
}

/** "Est 1h · Actual 1h 40m", or just the Estimate when no actual was given. */
export function formatEstimateVsActual(estimateMinutes: number | null, actualMinutes: number | null): string {
  const parts: string[] = [];
  if (estimateMinutes) parts.push(`Est ${formatEstimate(estimateMinutes)}`);
  if (actualMinutes) parts.push(`Actual ${formatEstimate(actualMinutes)}`);
  return parts.join(" · ");
}
