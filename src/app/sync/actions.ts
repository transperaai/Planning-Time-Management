"use server";

import { revalidatePath } from "next/cache";
import { dismissSyncNotice, explainSyncNotice } from "@/lib/sync";
import { requireWorkspace } from "@/lib/workspace";

export async function dismissSyncNoticeAction(noticeId: string): Promise<void> {
  const { ownerId } = await requireWorkspace();
  await dismissSyncNotice(ownerId, noticeId);
  revalidatePath("/", "layout");
}

export async function explainSyncNoticeAction(noticeId: string, reason: string): Promise<{ ok: boolean; message?: string }> {
  const { ownerId } = await requireWorkspace();
  const result = await explainSyncNotice(ownerId, noticeId, reason);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}
