import type { ReactNode } from "react";
import Link from "next/link";
import { inboxCount } from "@/lib/inbox";
import { ritualNudge as shouldNudge } from "@/lib/ritual";
import type { Workspace } from "@/lib/workspace";
import { AppHeader } from "./app-header";
import { CaptureBox } from "./capture-box";
import { DemoBanner } from "./demo-banner";
import { RefreshOnFocus } from "./refresh-on-focus";
import { SyncNotices } from "./sync-notices";

type Props = { workspace: Workspace; wide?: boolean; ritualNudge?: boolean; children: ReactNode };

export async function AppShell({ workspace, wide = false, ritualNudge = true, children }: Props) {
  const [waiting, nudge] = await Promise.all([inboxCount(workspace.ownerId), ritualNudge ? shouldNudge(workspace.ownerId) : false]);
  return (
    <>
      {workspace.demo && <DemoBanner />}
      <AppHeader user={workspace.viewer.user} demo={workspace.demo} inboxCount={waiting} wide={wide} />
      {nudge && (
        <aside aria-label="Friday Ritual" className="border-b border-[#d9c48f] bg-[#fff4d6]">
          <div className={`mx-auto flex w-full flex-wrap items-center justify-between gap-3 px-6 py-2.5 text-sm ${wide ? "max-w-6xl" : "max-w-4xl"}`}>
            <p>It&apos;s Ritual time. Half an hour now and next week is decided before the weekend.</p>
            <Link href="/ritual" className="rounded-lg bg-accent px-3 py-1.5 font-medium text-white">
              Start the Friday Ritual
            </Link>
          </div>
        </aside>
      )}
      <SyncNotices ownerId={workspace.ownerId} wide={wide} />
      <main className={`mx-auto w-full flex-1 px-6 py-10 ${wide ? "max-w-6xl" : "max-w-4xl"}`}>{children}</main>
      <CaptureBox />
      <RefreshOnFocus />
    </>
  );
}
