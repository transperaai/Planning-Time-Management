import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { TaskEditor, type ProjectOption } from "@/components/task-editor";
import { getCapacitySettings } from "@/lib/capacity";
import { getPlan } from "@/lib/plan";
import { getTask } from "@/lib/tasks";
import { openWorkspace } from "@/lib/open-workspace";

export const metadata: Metadata = { title: "Task · Planner" };

export default async function TaskPage({ params, searchParams }: PageProps<"/tasks/[id]">) {
  const { id } = await params;
  const fromRitual = (await searchParams).from === "ritual";
  const workspace = await openWorkspace();
  const [task, plan, capacity] = await Promise.all([
    getTask(workspace.ownerId, id),
    getPlan(workspace.ownerId),
    getCapacitySettings(workspace.ownerId),
  ]);
  if (!task) notFound();

  const projects: ProjectOption[] = [
    ...plan.outcomes.flatMap((o) => o.projects.map((p) => ({ id: p.id, title: p.title, group: o.title }))),
    ...plan.lifeAdmin.map((p) => ({ id: p.id, title: p.title, group: "Life admin" })),
  ];

  return (
    <AppShell workspace={workspace}>
      <Link href={fromRitual ? "/ritual" : "/inbox"} className="text-sm text-muted hover:text-foreground">
        {fromRitual ? "← Back to the Ritual" : "← Inbox"}
      </Link>
      <TaskEditor key={task.id} task={task} projects={projects} bufferPercent={capacity.bufferPercent} />
    </AppShell>
  );
}
