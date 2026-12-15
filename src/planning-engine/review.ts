import { formatEstimate } from "./tasks";

export type DoneTask = { id: string; title: string; estimateMinutes: number | null; actualMinutes: number | null };

export type EstimateRow = DoneTask & {
  /** actual − estimate, when both are known. Positive means it took longer. */
  differenceMinutes: number | null;
};

export type EstimateSummary = {
  rows: EstimateRow[];
  /** Total actual ÷ total estimate, over Tasks with both. Null when there's nothing to compare. */
  ratio: number | null;
  estimateMinutes: number;
  actualMinutes: number;
};

export function estimateSummary(tasks: DoneTask[]): EstimateSummary {
  const rows = tasks.map((t) => ({
    ...t,
    differenceMinutes: t.estimateMinutes && t.actualMinutes ? t.actualMinutes - t.estimateMinutes : null,
  }));
  const both = tasks.filter((t) => t.estimateMinutes && t.actualMinutes);
  const estimateMinutes = both.reduce((s, t) => s + t.estimateMinutes!, 0);
  const actualMinutes = both.reduce((s, t) => s + t.actualMinutes!, 0);
  return { rows, ratio: estimateMinutes ? Math.round((actualMinutes / estimateMinutes) * 10) / 10 : null, estimateMinutes, actualMinutes };
}

/** "+40m", "−15m", "on the dot". */
export function formatDifference(minutes: number): string {
  if (minutes === 0) return "on the dot";
  return `${minutes > 0 ? "+" : "−"}${formatEstimate(Math.abs(minutes))}`;
}

/** A mirror, not a telling-off. */
export function ratioSentence(ratio: number | null): string {
  if (ratio === null) return "No actual times logged this week, so there's nothing to compare yet.";
  if (ratio === 1) return "You took 1.0× your estimates: spot on.";
  if (ratio < 1) return `You took ${ratio.toFixed(1)}× your estimates: quicker than you thought.`;
  return `You took ${ratio.toFixed(1)}× your estimates.`;
}

/** Work placed on a weekend is a sign there's more work than time: a Resourcing signal. */
export function isResourcingSignal(override: { kind: string }): boolean {
  return override.kind === "weekend";
}
