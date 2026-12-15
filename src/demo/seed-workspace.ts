import "server-only";
import { addToInbox } from "@/lib/inbox";
import { demoInboxTitles } from "./seed";

/** Fills a fresh demo workspace with its seeded data. */
export async function seedDemoWorkspace(ownerId: string, now = new Date()): Promise<void> {
  const minutes = 60_000;
  for (const [i, title] of demoInboxTitles.entries()) {
    // Spread over the last few days so "newest first" is visible.
    const createdAt = new Date(now.getTime() - (demoInboxTitles.length - i) * 7 * 60 * minutes);
    await addToInbox(ownerId, title, createdAt);
  }
}
