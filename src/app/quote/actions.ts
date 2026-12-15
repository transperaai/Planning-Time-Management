"use server";

import { quoteFor } from "@/lib/quote";
import { requireWorkspace } from "@/lib/workspace";
import { parseEstimate, type Quote } from "@/planning-engine";

export type QuoteResult = { ok: true; quote: Quote } | { ok: false; message: string };

/** A Quote only reads; it never creates or changes Tasks or calendar events. */
export async function getQuoteAction(estimate: string, startDate: string): Promise<QuoteResult> {
  const workspace = await requireWorkspace();
  const minutes = parseEstimate(estimate);
  if (!minutes) return { ok: false, message: "Try something like 10 hours, 6h or 90m." };
  if (minutes > 400 * 60) return { ok: false, message: "That's more than 400 hours. Break it into phases and quote each one." };
  const start = /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : null;
  try {
    return { ok: true, quote: await quoteFor(workspace, minutes, start) };
  } catch (error) {
    console.error("[quote] failed", error);
    return { ok: false, message: "Couldn't reach your calendar just now, so there's no honest date yet. Please try again." };
  }
}
