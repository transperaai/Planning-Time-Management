"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { finishRitual, goToRitualStep, startRitual, type RitualMove } from "@/lib/ritual";
import { parkTask } from "@/lib/someday";
import { getTask } from "@/lib/tasks";
import { requireWorkspace } from "@/lib/workspace";
import { RITUAL_STEPS, type RitualStep } from "@/planning-engine";

export async function startRitualAction(): Promise<void> {
  const workspace = await requireWorkspace();
  await startRitual(workspace);
  revalidatePath("/", "layout");
  redirect("/ritual");
}

export async function goToRitualStepAction(step: RitualStep): Promise<RitualMove> {
  if (!RITUAL_STEPS.includes(step)) return { ok: false, message: "That step doesn't exist." };
  const workspace = await requireWorkspace();
  const result = await goToRitualStep(workspace, step);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

export async function finishRitualAction(): Promise<RitualMove> {
  const workspace = await requireWorkspace();
  const result = await finishRitual(workspace);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

/** From the Inbox step: not now, maybe later. */
export async function inboxToSomedayAction(id: string): Promise<void> {
  const workspace = await requireWorkspace();
  const item = await getTask(workspace.ownerId, id);
  if (item?.status !== "inbox") return;
  await parkTask(workspace, id);
  revalidatePath("/", "layout");
}
