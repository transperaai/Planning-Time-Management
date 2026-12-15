/** Focus means few things at once: at most this many active Outcomes, unless changed. */
export const DEFAULT_OUTCOME_CAP = 3;
export const OUTCOME_CAP_LIMITS = { min: 1, max: 10 } as const;

export function outcomeCapProblems(cap: number): string[] {
  return Number.isInteger(cap) && cap >= OUTCOME_CAP_LIMITS.min && cap <= OUTCOME_CAP_LIMITS.max
    ? []
    : [`Pick a limit between ${OUTCOME_CAP_LIMITS.min} and ${OUTCOME_CAP_LIMITS.max}.`];
}

/** Whether one more active Outcome needs another to step aside first. */
export function outcomeCapReached(activeCount: number, cap: number): boolean {
  return activeCount >= cap;
}
