import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { InboxList } from "@/components/inbox-list";
import { listInbox } from "@/lib/inbox";
import { formatEstimate } from "@/planning-engine";
import { requireWorkspace } from "@/lib/workspace";

export const metadata: Metadata = { title: "Inbox · Planner" };

export default async function InboxPage() {
  const workspace = await requireWorkspace();
  const items = await listInbox(workspace.ownerId);

  return (
    <AppShell workspace={workspace}>
      <div className="flex items-baseline justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">Inbox</h1>
        <p className="text-muted">{items.length === 1 ? "1 item waiting" : `${items.length} items waiting`}</p>
      </div>
      <p className="mt-1 text-sm text-muted">
        Everything you&apos;ve dumped out of your head, newest first. Open one to turn it into a Task. Press{" "}
        <kbd className="rounded border border-line px-1">N</kbd> to add more.
      </p>
      <InboxList
        items={items.map((i) => ({
          id: i.id,
          title: i.title,
          createdAt: i.createdAt.toISOString(),
          detail: i.estimateMinutes ? formatEstimate(i.estimateMinutes) : null,
        }))}
      />
    </AppShell>
  );
}
