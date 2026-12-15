import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { BoundariesEditor } from "@/components/boundaries-editor";
import { CapacityEditor } from "@/components/capacity-editor";
import { MinimumsEditor } from "@/components/minimums-editor";
import { getBoundaries } from "@/lib/boundaries";
import { getCapacitySettings } from "@/lib/capacity";
import { getMinimums } from "@/lib/protected";
import { openWorkspace } from "@/lib/open-workspace";

export const metadata: Metadata = { title: "Boundaries · Planner" };

export default async function BoundariesPage() {
  const workspace = await openWorkspace();
  const [template, capacity, minimums] = await Promise.all([
    getBoundaries(workspace.ownerId),
    getCapacitySettings(workspace.ownerId),
    getMinimums(workspace.ownerId),
  ]);
  return (
    <AppShell workspace={workspace}>
      <h1 className="text-3xl font-semibold tracking-tight">Boundaries</h1>
      <p className="mt-1 text-muted">
        The shape of your week. Work only gets planned in the green; everything else is protected.
      </p>
      <BoundariesEditor saved={template} previewAt={new Date().toISOString()} />
      <CapacityEditor saved={capacity} />
      <MinimumsEditor saved={minimums} />
    </AppShell>
  );
}
