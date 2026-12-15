"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { deleteTask, markDone, reopenTask, saveTask, splitTask, TaskError, type TaskInput } from "@/lib/tasks";
import { parkTask } from "@/lib/someday";
import { markReady, type GateDecision, type GateResult } from "@/lib/gate";
import { requireWorkspace } from "@/lib/workspace";

export type TaskActionResult = { ok: true } | { ok: false; message: string };

async function run(fn: (ownerId: string) => Promise<void>): Promise<TaskActionResult> {
  const { ownerId } = await requireWorkspace();
  try {
    await fn(ownerId);
  } catch (error) {
    if (error instanceof TaskError) return { ok: false, message: error.message };
    throw error;
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function saveTaskAction(id: string, input: TaskInput) {
  return run((ownerId) => saveTask(ownerId, id, input));
}

/** Marks a Task Ready, through the Capacity gate if it has a due date. */
export async function markReadyAction(id: string, input: TaskInput, decision?: GateDecision): Promise<GateResult> {
  const workspace = await requireWorkspace();
  const result = await markReady(workspace, id, input, decision);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

export async function splitTaskAction(id: string, parts: { title: string; estimateMinutes: number }[]) {
  return run((ownerId) => splitTask(ownerId, id, parts));
}

export async function sendToSomedayAction(id: string) {
  await parkTask(await requireWorkspace(), id);
  revalidatePath("/", "layout");
  redirect("/inbox");
}

export async function deleteTaskAction(id: string) {
  const { ownerId } = await requireWorkspace();
  await deleteTask(ownerId, id);
  revalidatePath("/", "layout");
  redirect("/inbox");
}

/** Ticks a Task done, with how long it actually took (null to skip). */
export async function markDoneAction(id: string, actualMinutes: number | null) {
  return run((ownerId) => markDone(ownerId, id, actualMinutes));
}

export async function reopenTaskAction(id: string) {
  return run((ownerId) => reopenTask(ownerId, id));
}
