import { BUFFER_LIMITS } from "./capacity";

/** Done Tasks with an actual time needed before suggesting a Buffer. */
export const BUFFER_SUGGESTION_MIN_TASKS = 10;
/** How far the suggestion has to move (in percent, 20 = 0.2×) before an ignored one comes back. */
export const BUFFER_SUGGESTION_MOVE = 20;
/** Share trimmed off each end before averaging, so one disaster or one fluke doesn't swing it. */
const TRIM = 0.1;

export type EstimateSample = { estimateMinutes: number; actualMinutes: number };

/** Mean of actual ÷ estimate with the highest and lowest 10% dropped. */
export function trimmedRatio(samples: EstimateSample[]): number | null {
  const ratios = samples
    .filter((s) => s.estimateMinutes > 0 && s.actualMinutes > 0)
    .map((s) => s.actualMinutes / s.estimateMinutes)
    .sort((a, b) => a - b);
  if (!ratios.length) return null;
  const cut = Math.floor(ratios.length * TRIM);
  const kept = ratios.slice(cut, ratios.length - cut);
  return kept.reduce((s, r) => s + r, 0) / kept.length;
}

export type BufferSuggestion =
  | { kind: "not-enough"; have: number; needed: number }
  /** Your Buffer already matches how long things take. */
  | { kind: "matches"; ratio: number }
  /** You said no to about this number already. */
  | { kind: "ignored"; ratio: number; suggestedPercent: number }
  | { kind: "suggest"; ratio: number; suggestedPercent: number; currentPercent: number };

export function bufferSuggestion(samples: EstimateSample[], currentPercent: number, ignoredPercent: number | null): BufferSuggestion {
  const usable = samples.filter((s) => s.estimateMinutes > 0 && s.actualMinutes > 0);
  if (usable.length < BUFFER_SUGGESTION_MIN_TASKS) {
    return { kind: "not-enough", have: usable.length, needed: BUFFER_SUGGESTION_MIN_TASKS - usable.length };
  }
  const exact = trimmedRatio(usable)!;
  const suggestedPercent = Math.min(BUFFER_LIMITS.max, Math.max(BUFFER_LIMITS.min, Math.round(exact * 10) * 10));
  const ratio = suggestedPercent / 100;
  if (suggestedPercent === currentPercent) return { kind: "matches", ratio };
  if (ignoredPercent !== null && Math.abs(suggestedPercent - ignoredPercent) < BUFFER_SUGGESTION_MOVE) {
    return { kind: "ignored", ratio, suggestedPercent };
  }
  return { kind: "suggest", ratio, suggestedPercent, currentPercent };
}

const times = (percent: number) => `${(percent / 100).toFixed(1)}×`;

/** "Your Tasks take 1.7× your estimates. Change Buffer from 1.5× to 1.7×?" */
export function bufferSuggestionSentence(s: Extract<BufferSuggestion, { kind: "suggest" }>): string {
  return `Your Tasks take ${times(s.suggestedPercent)} your estimates. Change Buffer from ${times(s.currentPercent)} to ${times(s.suggestedPercent)}?`;
}

export function notEnoughSentence(s: Extract<BufferSuggestion, { kind: "not-enough" }>): string {
  const more = s.needed === 1 ? "1 more done Task" : `${s.needed} more done Tasks`;
  return `Log the actual time on ${more} and you'll get a Buffer suggestion based on how long things really take.`;
}
