import { DateTime } from "luxon";
import { getBoundaries } from "@/lib/boundaries";
import { listSyncNotices } from "@/lib/sync";
import { SyncNoticeList, type SyncNoticeItem } from "./sync-notice-list";

/** Things that changed on the Planned calendar in Google, shown at the top of every page until handled. */
export async function SyncNotices({ ownerId, wide }: { ownerId: string; wide: boolean }) {
  const notices = await listSyncNotices(ownerId);
  if (notices.length === 0) return null;
  const { timeZone } = await getBoundaries(ownerId);
  const when = (d: Date | null) => {
    if (!d) return "";
    const t = DateTime.fromJSDate(d, { zone: timeZone });
    return `${t.toFormat("ccc d LLL")}, ${t.toFormat(t.minute ? "h:mma" : "ha").toLowerCase()}`;
  };
  const items: SyncNoticeItem[] = notices.map((n) => ({
    id: n.id,
    kind: n.kind,
    taskTitle: n.taskTitle,
    wallLabel: n.wallLabel,
    isTask: n.taskId !== null,
    when: when(n.start),
    weekHref: n.start ? `/week?week=${DateTime.fromJSDate(n.start, { zone: timeZone }).toISODate()}` : "/week",
  }));
  return <SyncNoticeList notices={items} wide={wide} />;
}
