"use server";

import { revalidatePath } from "next/cache";
import {
  createOutcome,
  createProject,
  moveProject,
  parseHome,
  PlanError,
  updateOutcome,
  updateProject,
} from "@/lib/plan";
import {
  addOutcome,
  parkOutcome,
  parkProject,
  previewParkOutcome,
  reactivateOutcome,
  reactivateProject,
  reactivateTask,
  saveOutcomeCap,
  type CapChoice,
  type CapResult,
  type ParkPreview,
} from "@/lib/someday";
import { requireWorkspace, type Workspace } from "@/lib/workspace";

export type FormResult = { ok: true } | { ok: false; message: string };

async function run(fn: (ownerId: string) => Promise<unknown>): Promise<FormResult> {
  const { ownerId } = await requireWorkspace();
  try {
    await fn(ownerId);
  } catch (error) {
    if (error instanceof PlanError) return { ok: false, message: error.message };
    throw error;
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

export async function saveOutcome(form: FormData): Promise<FormResult> {
  const id = text(form, "id");
  const input = { title: text(form, "title"), why: text(form, "why") };
  return run((ownerId) => (id ? updateOutcome(ownerId, id, input) : createOutcome(ownerId, input)));
}

export async function saveProject(form: FormData): Promise<FormResult> {
  const id = text(form, "id");
  const input = { title: text(form, "title"), why: text(form, "why") };
  return run(async (ownerId) => {
    if (id) return updateProject(ownerId, id, input);
    return createProject(ownerId, { ...input, home: parseHome(text(form, "home")) });
  });
}

export async function moveProjectTo(id: string, home: string): Promise<FormResult> {
  return run((ownerId) => moveProject(ownerId, id, parseHome(home)));
}

async function guard<T>(fn: (workspace: Workspace) => Promise<T>): Promise<T | { ok: false; message: string }> {
  const workspace = await requireWorkspace();
  try {
    const result = await fn(workspace);
    revalidatePath("/", "layout");
    return result;
  } catch (error) {
    if (error instanceof PlanError) return { ok: false, message: error.message };
    throw error;
  }
}

export async function addOutcomeAction(input: { title: string; why: string }, choice?: CapChoice): Promise<CapResult> {
  return guard((ws) => addOutcome(ws, input, choice));
}

export async function reactivateOutcomeAction(id: string, choice?: CapChoice): Promise<CapResult> {
  return guard((ws) => reactivateOutcome(ws, id, choice));
}

export async function previewParkOutcomeAction(id: string): Promise<ParkPreview> {
  const { ownerId } = await requireWorkspace();
  return previewParkOutcome(ownerId, id);
}

export async function parkOutcomeAction(id: string): Promise<FormResult> {
  return guard(async (ws) => {
    await parkOutcome(ws, id);
    return { ok: true as const };
  });
}

export async function parkProjectAction(id: string): Promise<FormResult> {
  return guard(async (ws) => {
    await parkProject(ws, id);
    return { ok: true as const };
  });
}

export async function reactivateProjectAction(id: string): Promise<FormResult> {
  return guard(async (ws) => {
    await reactivateProject(ws.ownerId, id);
    return { ok: true as const };
  });
}

export async function reactivateTaskAction(id: string): Promise<FormResult> {
  return guard(async (ws) => {
    await reactivateTask(ws.ownerId, id);
    return { ok: true as const };
  });
}

export async function saveOutcomeCapAction(cap: number): Promise<FormResult> {
  return guard(async (ws) => {
    const problems = await saveOutcomeCap(ws.ownerId, Math.round(Number(cap)));
    return problems.length ? { ok: false as const, message: problems[0] } : { ok: true as const };
  });
}
