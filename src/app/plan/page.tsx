import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { PlanBoard } from "@/components/plan-board";
import { getPlan } from "@/lib/plan";
import { listTasks } from "@/lib/tasks";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Plan · Planner" };

export default async function PlanPage() {
  const workspace = await requireWorkspace();
  const [plan, tasks] = await Promise.all([
    getPlan(workspace.ownerId),
    listTasks(workspace.ownerId, ["inbox", "ready", "scheduled", "someday"]),
  ]);
  return (
    <AppShell workspace={workspace}>
      <h1 className="text-3xl font-semibold tracking-tight">Plan</h1>
      <p className="mt-1 text-muted">The big picture and the next concrete goals, on one page.</p>
      <PlanBoard plan={plan} tasks={tasks} />
    </AppShell>
  );
}
