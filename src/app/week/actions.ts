"use server";

import { revalidatePath } from "next/cache";
import { placeTask, unscheduleTask, type ScheduleResult } from "@/lib/schedule";
import { pretendGoogleChange, type PretendChange } from "@/lib/demo-google";
import { requireWorkspace } from "@/lib/workspace";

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
