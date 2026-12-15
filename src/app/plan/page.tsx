import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { PlanBoard } from "@/components/plan-board";
import { getPlan } from "@/lib/plan";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Plan · Planner" };

export default async function PlanPage() {
  const workspace = await requireWorkspace();
  const plan = await getPlan(workspace.ownerId);
  return (
    <AppShell workspace={workspace}>
      <h1 className="text-3xl font-semibold tracking-tight">Plan</h1>
      <p className="mt-1 text-muted">The big picture and the next concrete goals, on one page.</p>
      <PlanBoard plan={plan} />
    </AppShell>
  );
}
