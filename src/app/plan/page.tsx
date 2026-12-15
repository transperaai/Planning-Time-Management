import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { PlanBoard } from "@/components/plan-board";
import { getPlan } from "@/lib/plan";
import { getOutcomeCap } from "@/lib/someday";
import { listTasks } from "@/lib/tasks";
import { openWorkspace } from "@/lib/open-workspace";

export const metadata: Metadata = { title: "Plan · Planner" };

export default async function PlanPage() {
  const workspace = await openWorkspace();
  const [plan, tasks, outcomeCap] = await Promise.all([
    getPlan(workspace.ownerId),
    listTasks(workspace.ownerId, ["inbox", "ready", "scheduled", "someday", "done"]),
    getOutcomeCap(workspace.ownerId),
  ]);
  return (
    <AppShell workspace={workspace}>
      <h1 className="text-3xl font-semibold tracking-tight">Plan</h1>
      <p className="mt-1 text-muted">The big picture and the next concrete goals, on one page.</p>
      <PlanBoard plan={plan} tasks={tasks} outcomeCap={outcomeCap} />
    </AppShell>
  );
}
