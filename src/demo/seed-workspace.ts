import "server-only";
import { addToInbox } from "@/lib/inbox";
import { createOutcome, createProject } from "@/lib/plan";
import { demoInboxTitles, demoLifeAdminProjects, demoOutcomes } from "./seed";

/** Fills a fresh demo workspace with its seeded data. */
export async function seedDemoWorkspace(ownerId: string, now = new Date()): Promise<void> {
  const minutes = 60_000;
  // Distinct, increasing timestamps keep the seeded order stable.
  let tick = now.getTime() - 60 * minutes;
  const next = () => new Date((tick += 1000));

  for (const o of demoOutcomes) {
    const outcomeId = await createOutcome(ownerId, { title: o.title, why: o.why }, next());
    for (const title of o.projects) {
      await createProject(ownerId, { title, why: "", home: { kind: "outcome", outcomeId } }, next());
    }
  }
  for (const title of demoLifeAdminProjects) {
    await createProject(ownerId, { title, why: "", home: { kind: "life-admin" } }, next());
  }

  for (const [i, title] of demoInboxTitles.entries()) {
    // Spread over the last few days so "newest first" is visible.
    const createdAt = new Date(now.getTime() - (demoInboxTitles.length - i) * 7 * 60 * minutes);
    await addToInbox(ownerId, title, createdAt);
  }
}
