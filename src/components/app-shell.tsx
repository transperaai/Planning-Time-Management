import type { ReactNode } from "react";
import { inboxCount } from "@/lib/inbox";
import type { Workspace } from "@/lib/workspace";
import { AppHeader } from "./app-header";
import { CaptureBox } from "./capture-box";
import { DemoBanner } from "./demo-banner";
import { RefreshOnFocus } from "./refresh-on-focus";
import { SyncNotices } from "./sync-notices";

export async function AppShell({ workspace, wide = false, children }: { workspace: Workspace; wide?: boolean; children: ReactNode }) {
  const waiting = await inboxCount(workspace.ownerId);
  return (
    <>
      {workspace.demo && <DemoBanner />}
      <AppHeader user={workspace.viewer.user} demo={workspace.demo} inboxCount={waiting} wide={wide} />
      <SyncNotices ownerId={workspace.ownerId} wide={wide} />
      <main className={`mx-auto w-full flex-1 px-6 py-10 ${wide ? "max-w-6xl" : "max-w-4xl"}`}>{children}</main>
      <CaptureBox />
      <RefreshOnFocus />
    </>
  );
}
