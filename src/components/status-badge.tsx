const LABEL: Record<string, string> = {
  inbox: "Inbox",
  ready: "Ready",
  scheduled: "Scheduled",
  done: "Done",
  dropped: "Dropped",
  someday: "Someday",
};

const STYLE: Record<string, string> = {
  inbox: "bg-line text-muted",
  ready: "bg-accent-soft text-accent",
  scheduled: "bg-[#dfe7f5] text-[#2f4f80]",
  done: "bg-[#e3efe0] text-[#3c6b33]",
  dropped: "bg-line text-muted line-through",
  someday: "bg-[#efe8d8] text-[#7a6330]",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs whitespace-nowrap ${STYLE[status] ?? STYLE.inbox}`}>
      {LABEL[status] ?? status}
    </span>
  );
}
