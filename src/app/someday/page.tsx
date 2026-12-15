import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { SomedayShelfView } from "@/components/someday-shelf";
import { openWorkspace } from "@/lib/open-workspace";
import { getSomedayShelf } from "@/lib/someday";

export const metadata: Metadata = { title: "Someday · Planner" };

export default async function SomedayPage() {
  const workspace = await openWorkspace();
  const shelf = await getSomedayShelf(workspace.ownerId);
  return (
    <AppShell workspace={workspace}>
      <h1 className="text-3xl font-semibold tracking-tight">Someday</h1>
      <p className="mt-1 text-muted">Parked, not gone. Bring anything back when there&apos;s room for it.</p>
      <SomedayShelfView shelf={shelf} />
    </AppShell>
  );
}
