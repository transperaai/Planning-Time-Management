"use server";

import { revalidatePath } from "next/cache";
import { addToInbox, cleanTitle, deleteInboxItem } from "@/lib/inbox";
import { requireWorkspace } from "@/lib/workspace";

export type CaptureResult = { ok: true } | { ok: false; message: string };

export async function captureToInbox(rawTitle: string): Promise<CaptureResult> {
  const { ownerId } = await requireWorkspace();
  const title = cleanTitle(rawTitle);
  if (!title) return { ok: false, message: "Type something first." };
  await addToInbox(ownerId, title);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteFromInbox(id: string): Promise<void> {
  const { ownerId } = await requireWorkspace();
  await deleteInboxItem(ownerId, id);
  revalidatePath("/", "layout");
}
