import type { ReactNode } from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { inboxCount } from "@/lib/inbox";
import { ritualNudge as shouldNudge } from "@/lib/ritual";
import type { Workspace } from "@/lib/workspace";
import { AppSidebar } from "./app-sidebar";
import { CaptureBox } from "./capture-box";
import { DemoBanner } from "./demo-banner";
import { RefreshOnFocus } from "./refresh-on-focus";
import { SyncNotices } from "./sync-notices";

type Props = { workspace: Workspace; wide?: boolean; ritualNudge?: boolean; children: ReactNode };

export async function AppShell({ workspace, wide = false, ritualNudge = true, children }: Props) {
  const [waiting, nudge] = await Promise.all([inboxCount(workspace.ownerId), ritualNudge ? shouldNudge(workspace.ownerId) : false]);
  const width = wide ? "max-w-6xl" : "max-w-4xl";
  return (
    <div className="flex min-h-screen flex-1 flex-col md:flex-row">
      <AppSidebar user={workspace.viewer.user} demo={workspace.demo} inboxCount={waiting} />
      <div className="flex min-w-0 flex-1 flex-col">
        {workspace.demo && <DemoBanner />}
        {nudge && (
          <aside aria-label="Friday Ritual" className={`mx-auto mt-6 w-full px-6 ${width}`}>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-demo-line bg-demo px-4 py-3 text-sm">
              <p className="flex items-center gap-2">
                <Sparkles size={16} aria-hidden className="text-[#a07a1a]" />
                It&apos;s Ritual time. Half an hour now and next week is decided before the weekend.
              </p>
              <Link href="/ritual" className="rounded-lg bg-accent px-3 py-1.5 font-medium text-white hover:bg-accent-strong">
                Start the Friday Ritual
              </Link>
            </div>
          </aside>
        )}
        <SyncNotices ownerId={workspace.ownerId} wide={wide} />
        <main className={`mx-auto w-full flex-1 px-6 py-10 ${width}`}>{children}</main>
      </div>
      <CaptureBox />
      <RefreshOnFocus />
    </div>
  );
}
