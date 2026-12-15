import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { QuoteTool } from "@/components/quote-tool";
import { getCapacitySettings } from "@/lib/capacity";
import { openWorkspace } from "@/lib/open-workspace";

export const metadata: Metadata = { title: "Quote · Planner" };

export default async function QuotePage() {
  const workspace = await openWorkspace();
  const { bufferPercent } = await getCapacitySettings(workspace.ownerId);
  return (
    <AppShell workspace={workspace}>
      <h1 className="text-3xl font-semibold tracking-tight">Quote</h1>
      <p className="mt-1 text-muted">
        &ldquo;When can you have it?&rdquo; Get the earliest date you can actually hit, after your Buffer ({(bufferPercent / 100).toFixed(1)}×), Focus hours,
        Walls and what you&apos;ve already promised. Nothing gets scheduled.
      </p>
      <QuoteTool />
    </AppShell>
  );
}
