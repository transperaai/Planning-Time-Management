import type { ReactNode } from "react";
import { inboxCount } from "@/lib/inbox";
import type { Workspace } from "@/lib/workspace";
import { AppHeader } from "./app-header";
import { CaptureBox } from "./capture-box";
import { DemoBanner } from "./demo-banner";

export async function AppShell({ workspace, children }: { workspace: Workspace; children: ReactNode }) {
  const waiting = await inboxCount(workspace.ownerId);
  return (
    <>
      {workspace.demo && <DemoBanner />}
      <AppHeader user={workspace.viewer.user} demo={workspace.demo} inboxCount={waiting} />
      <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-10">{children}</main>
      <CaptureBox />
    </>
  );
}
