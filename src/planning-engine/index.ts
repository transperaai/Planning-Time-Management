/**
 * Planning engine: the pure, framework-free core of the app.
 *
 * Every rule about time lives here (Walls, Focus hours, Buffer, Capacity gate,
 * Quotes, weekly minimums). It does no I/O: callers pass in everything it
 * needs, including the user's time zone, and get plain answers back. It is
 * safe to import from client components.
 */
export { planningWeekOf, type TimeRange } from "./week";
export {
  DEFAULT_BOUNDARIES,
  boundaryProblems,
  friendlyTime,
  wallsForWeek,
  type BoundariesTemplate,
  type ClockTime,
  type IsoWeekday,
  type Wall,
  type WallKind,
} from "./boundaries";
export {
  MAX_TASK_MINUTES,
  formatEstimate,
  formatEstimateVsActual,
  parseEstimate,
  readyProblems,
  suggestSplit,
  type ReadyProblem,
} from "./tasks";
export { checkPlacement, type OverrideKind, type Placement } from "./placement";
export {
  BUFFER_LIMITS,
  DEFAULT_CAPACITY,
  FOCUS_LIMITS,
  WEEKLY_BUFFER_LIMITS,
  bufferedMinutes,
  capacityProblems,
  formatBufferedEstimate,
  formatHours,
  weekCapacity,
  type CapacitySettings,
  type WeekCapacity,
} from "./capacity";
export {
  capacityGate,
  dailyCapacity,
  freeBy,
  freeFor,
  type Commitment,
  type DayCapacity,
  type Gate,
  type GateInput,
} from "./gate";
export { DEFAULT_OUTCOME_CAP, OUTCOME_CAP_LIMITS, outcomeCapProblems, outcomeCapReached } from "./outcomes";
export { quote, quoteBreakdown, quoteDateShort, quoteSentence, type Quote, type QuoteInput } from "./quote";
export {
  DEFAULT_MINIMUMS,
  MINIMUM_RANGES,
  PROTECTED_BLOCK_MINUTES,
  PROTECTED_KINDS,
  PROTECTED_LABEL,
  minimumProblems,
  minimumProgress,
  protectedMoveNeedsReason,
  type MinimumProgress,
  type Minimums,
  type ProtectedBlockTimes,
  type ProtectedKind,
} from "./minimums";
export {
  estimateSummary,
  formatDifference,
  isResourcingSignal,
  ratioSentence,
  type DoneTask,
  type EstimateRow,
  type EstimateSummary,
} from "./review";
export {
  DEFAULT_RITUAL_REMINDER,
  RITUAL_STEPS,
  RITUAL_STEP_LABEL,
  furthestRitualStep,
  nextRitualReminder,
  ritualReminderProblems,
  ritualStepBlocker,
  ritualTime,
  ritualWeekFor,
  type RitualFacts,
  type RitualReminder,
  type RitualStep,
} from "./ritual";
export {
  coveredMinutes,
  insightRange,
  timeInsight,
  type Insight,
  type InsightInput,
  type InsightPeriod,
  type InsightRow,
  type InsightTask,
  type MinimumWeeks,
  type TaskHome,
} from "./insight";
export {
  BUFFER_SUGGESTION_MIN_TASKS,
  BUFFER_SUGGESTION_MOVE,
  bufferSuggestion,
  bufferSuggestionSentence,
  notEnoughSentence,
  trimmedRatio,
  type BufferSuggestion,
  type EstimateSample,
} from "./buffer-tuning";
