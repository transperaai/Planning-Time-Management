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
import { requireWorkspace } from "@/lib/workspace";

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
