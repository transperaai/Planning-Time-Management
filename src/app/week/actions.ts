"use server";

import { revalidatePath } from "next/cache";
import { placeTask, unscheduleTask, type ScheduleResult } from "@/lib/schedule";
import { pretendGoogleChange, type PretendChange } from "@/lib/demo-google";
import { addProtectedBlock, moveProtectedBlock, removeProtectedBlock, type ProtectedResult } from "@/lib/protected";
import { requireWorkspace } from "@/lib/workspace";
import type { ProtectedKind } from "@/planning-engine";

export async function placeTaskAction(taskId: string, startIso: string, overrideReason?: string): Promise<ScheduleResult> {
  const workspace = await requireWorkspace();
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) return { ok: false, message: "That time doesn't look right." };
  let result: ScheduleResult;
  try {
    result = await placeTask(workspace, { taskId, start, overrideReason });
  } catch (error) {
    console.error("[week] placing a task failed", error);
    return { ok: false, message: "Couldn't update your calendar just now. Nothing was changed; please try again." };
  }
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

export async function unscheduleTaskAction(taskId: string): Promise<{ ok: boolean; message?: string }> {
  const workspace = await requireWorkspace();
  try {
    await unscheduleTask(workspace, taskId);
  } catch (error) {
    console.error("[week] unscheduling failed", error);
    return { ok: false, message: "Couldn't update your calendar just now. Please try again." };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function pretendGoogleChangeAction(taskId: string, change: PretendChange): Promise<void> {
  const workspace = await requireWorkspace();
  if (!workspace.demo) return;
  await pretendGoogleChange(workspace, taskId, change);
  revalidatePath("/", "layout");
}

export async function addProtectedAction(kind: ProtectedKind, startIso: string): Promise<ProtectedResult> {
  const workspace = await requireWorkspace();
  if (kind !== "play" && kind !== "faith") return { ok: false, message: "Pick Play or Time with Jesus." };
  return protectedWrite(() => addProtectedBlock(workspace, kind, new Date(startIso)));
}

export async function moveProtectedAction(id: string, startIso: string, reason?: string): Promise<ProtectedResult> {
  const workspace = await requireWorkspace();
  return protectedWrite(() => moveProtectedBlock(workspace, id, new Date(startIso), reason));
}

export async function removeProtectedAction(id: string, reason: string): Promise<ProtectedResult> {
  const workspace = await requireWorkspace();
  return protectedWrite(() => removeProtectedBlock(workspace, id, reason));
}

async function protectedWrite(fn: () => Promise<ProtectedResult>): Promise<ProtectedResult> {
  let result: ProtectedResult;
  try {
    result = await fn();
  } catch (error) {
    console.error("[week] changing a Play or Faith block failed", error);
    return { ok: false, message: "Couldn't update your calendar just now. Nothing was changed; please try again." };
  }
  if (result.ok) revalidatePath("/", "layout");
  return result;
}
