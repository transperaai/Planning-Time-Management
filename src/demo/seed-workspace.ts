import "server-only";
import { addToInbox } from "@/lib/inbox";
import { createOutcome, createProject } from "@/lib/plan";
import { saveTask } from "@/lib/tasks";
import { demoInboxTitles, demoLifeAdminProjects, demoOutcomes, demoTasks } from "./seed";

/** Fills a fresh demo workspace with its seeded data. */
export async function seedDemoWorkspace(ownerId: string, now = new Date()): Promise<void> {
  const minutes = 60_000;
  // Distinct, increasing timestamps keep the seeded order stable.
  let tick = now.getTime() - 60 * minutes;
  const next = () => new Date((tick += 1000));

  const projectIds = new Map<string, string>();
  for (const o of demoOutcomes) {
    const outcomeId = await createOutcome(ownerId, { title: o.title, why: o.why }, next());
    for (const title of o.projects) {
      projectIds.set(title, await createProject(ownerId, { title, why: "", home: { kind: "outcome", outcomeId } }, next()));
    }
  }
  for (const title of demoLifeAdminProjects) {
    projectIds.set(title, await createProject(ownerId, { title, why: "", home: { kind: "life-admin" } }, next()));
  }

  for (const t of demoTasks) {
    const { id } = await addToInbox(ownerId, t.title, next());
    await saveTask(
      ownerId,
      id,
      { title: t.title, why: t.why, projectId: projectIds.get(t.project) ?? null, estimateMinutes: t.estimateMinutes, dueDate: null, dueKind: "soft", steps: [] },
      "ready",
    );
  }

  for (const [i, title] of demoInboxTitles.entries()) {
    // Spread over the last few days so "newest first" is visible.
    const createdAt = new Date(now.getTime() - (demoInboxTitles.length - i) * 7 * 60 * minutes);
    await addToInbox(ownerId, title, createdAt);
  }
}
