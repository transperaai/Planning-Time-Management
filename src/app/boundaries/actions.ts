"use server";

import { revalidatePath } from "next/cache";
import { saveBoundaries } from "@/lib/boundaries";
import { requireWorkspace } from "@/lib/workspace";
import type { BoundariesTemplate, CapacitySettings, IsoWeekday, Minimums, RitualReminder } from "@/planning-engine";
import { saveMinimums } from "@/lib/protected";
import { saveCapacitySettings } from "@/lib/capacity";
import { saveRitualReminder } from "@/lib/ritual";
import { acceptBufferSuggestion, ignoreBufferSuggestion } from "@/lib/buffer-tuning";

export type SaveBoundariesResult = { ok: true } | { ok: false; problems: string[] };

export async function saveBoundariesAction(
  input: Omit<BoundariesTemplate, "timeZone">,
): Promise<SaveBoundariesResult> {
  const { ownerId } = await requireWorkspace();
  const template: BoundariesTemplate = {
    timeZone: "Australia/Melbourne", // single user, fixed for now
    wake: String(input.wake),
    workStart: String(input.workStart),
    workEnd: String(input.workEnd),
    screensOff: String(input.screensOff),
    sleep: String(input.sleep),
    workDays: input.workDays.filter((d): d is IsoWeekday => Number.isInteger(d) && d >= 1 && d <= 7),
  };
  const problems = await saveBoundaries(ownerId, template);
  if (problems.length) return { ok: false, problems };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function saveCapacityAction(input: CapacitySettings): Promise<SaveBoundariesResult> {
  const { ownerId } = await requireWorkspace();
  const settings: CapacitySettings = {
    bufferPercent: Math.round(Number(input.bufferPercent)),
    focusMinutesPerDay: Math.round(Number(input.focusMinutesPerDay)),
    weeklyBufferPercent: Math.round(Number(input.weeklyBufferPercent)),
  };
  const problems = await saveCapacitySettings(ownerId, settings);
  if (problems.length) return { ok: false, problems };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function saveMinimumsAction(input: Minimums): Promise<SaveBoundariesResult> {
  const { ownerId } = await requireWorkspace();
  const problems = await saveMinimums(ownerId, { play: Math.round(Number(input.play)), faith: Math.round(Number(input.faith)) });
  if (problems.length) return { ok: false, problems };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function saveRitualReminderAction(input: RitualReminder): Promise<SaveBoundariesResult> {
  const workspace = await requireWorkspace();
  const problems = await saveRitualReminder(workspace, { weekday: Number(input.weekday) as RitualReminder["weekday"], time: String(input.time) });
  if (problems.length) return { ok: false, problems };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function acceptBufferSuggestionAction(): Promise<{ ok: boolean }> {
  const { ownerId } = await requireWorkspace();
  const result = await acceptBufferSuggestion(ownerId);
  revalidatePath("/", "layout");
  return result;
}

export async function ignoreBufferSuggestionAction(): Promise<void> {
  const { ownerId } = await requireWorkspace();
  await ignoreBufferSuggestion(ownerId);
  revalidatePath("/", "layout");
}
