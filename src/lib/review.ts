import "server-only";
import { and, asc, eq, gte, lt } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import {
  estimateSummary,
  isResourcingSignal,
  minimumProgress,
  planningWeekOf,
  type EstimateSummary,
  type MinimumProgress,
  type TimeRange,
} from "@/planning-engine";
import { getBoundaries } from "./boundaries";
import { getDb, schema } from "./db";
import { getMinimums, listProtectedBlocks } from "./protected";

const { task, override, capacityDecision } = schema;

export type ReviewOverride = {
  id: string;
  title: string;
  kind: string;
  wallLabel: string;
  reason: string;
  start: Date;
  resourcingSignal: boolean;
};

export type WeeklyReview = {
  week: TimeRange;
  timeZone: string;
  estimates: EstimateSummary;
  overrides: ReviewOverride[];
  decisions: { id: string; kind: "drop" | "push" | "shrink"; taskTitle: string; detail: string; createdAt: Date }[];
  minimums: MinimumProgress;
};

/** Everything about one planning week, looking back. Reads only. */
export async function getWeeklyReview(ownerId: string, weekOf: Date): Promise<WeeklyReview> {
  const { timeZone } = await getBoundaries(ownerId);
  const week = planningWeekOf(weekOf, timeZone);
  const db = await getDb();
  const inWeek = (col: AnyPgColumn) => and(gte(col, week.start), lt(col, week.end));

  const [done, overrides, decisions, kept, minimums] = await Promise.all([
    db
      .select({ id: task.id, title: task.title, estimateMinutes: task.estimateMinutes, actualMinutes: task.actualMinutes })
      .from(task)
      .where(and(eq(task.ownerId, ownerId), eq(task.status, "done"), inWeek(task.doneAt)))
      .orderBy(asc(task.doneAt)),
    db.select().from(override).where(and(eq(override.ownerId, ownerId), inWeek(override.start))).orderBy(asc(override.start)),
    db
      .select()
      .from(capacityDecision)
      .where(and(eq(capacityDecision.ownerId, ownerId), inWeek(capacityDecision.createdAt)))
      .orderBy(asc(capacityDecision.createdAt)),
    listProtectedBlocks(ownerId, week),
    getMinimums(ownerId),
  ]);

  return {
    week,
    timeZone,
    estimates: estimateSummary(done),
    overrides: overrides.map((o) => ({
      id: o.id,
      title: o.taskTitle,
      kind: o.kind,
      wallLabel: o.wallLabel,
      reason: o.reason,
      start: o.start,
      resourcingSignal: isResourcingSignal(o),
    })),
    decisions: decisions.map((d) => ({ id: d.id, kind: d.kind, taskTitle: d.taskTitle, detail: d.detail, createdAt: d.createdAt })),
    minimums: minimumProgress(kept, week, minimums),
  };
}
