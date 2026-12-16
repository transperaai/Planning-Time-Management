"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { dismissSyncNoticeAction, explainSyncNoticeAction } from "@/app/sync/actions";

export type SyncNoticeItem = {
  id: string;
  kind: "removed" | "moved-into-wall";
  taskTitle: string;
  wallLabel: string | null;
  /** False for Play and Faith blocks, which aren't Tasks. */
  isTask: boolean;
  when: string;
  weekHref: string;
};

export function SyncNoticeList({ notices, wide }: { notices: SyncNoticeItem[]; wide: boolean }) {
  return (
    <section aria-label="Changes from Google Calendar" className={`mx-auto mt-4 w-full space-y-2 px-6 ${wide ? "max-w-6xl" : "max-w-4xl"}`}>
      {notices.map((n) => (n.kind === "removed" ? <RemovedNotice key={n.id} notice={n} /> : <WallNotice key={n.id} notice={n} />))}
    </section>
  );
}

function RemovedNotice({ notice }: { notice: SyncNoticeItem }) {
  const [pending, start] = useTransition();
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-card px-4 py-3 text-sm shadow-card">
      <p>
        <span className="font-medium">Removed from calendar in Google:</span> {notice.taskTitle}.{" "}
        {notice.isTask ? "It's back in Ready whenever you want to place it again." : "Add it back on the Week if you still want it."}
      </p>
      <button
        type="button"
        disabled={pending}
        onClick={() => start(() => dismissSyncNoticeAction(notice.id))}
        className="rounded-lg border border-line bg-white px-3 py-1.5 hover:border-accent disabled:opacity-60"
        aria-label={`OK, dismiss notice about ${notice.taskTitle}`}
      >
        OK
      </button>
    </div>
  );
}

function WallNotice({ notice }: { notice: SyncNoticeItem }) {
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fieldId = `why-${notice.id}`;
  return (
    <form
      aria-label={`Moved into a Wall: ${notice.taskTitle}`}
      className="rounded-xl border border-[#e8d49a] bg-[#fff8e6] px-4 py-3 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const result = await explainSyncNoticeAction(notice.id, reason);
          setMessage(result.ok ? null : (result.message ?? "Something went wrong. Please try again."));
        });
      }}
    >
      <p>
        You moved <span className="font-medium">{notice.taskTitle}</span> to {notice.when} in Google. That&apos;s inside a
        Wall: {notice.wallLabel}.
      </p>
      <label htmlFor={fieldId} className="mt-2 block font-medium">
        Why break this boundary?
      </label>
      <textarea
        id={fieldId}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        rows={2}
        maxLength={1000}
        className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2"
      />
      {message && (
        <p role="alert" className="mt-1 text-[#8a4b00]">
          {message}
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="rounded-lg bg-accent px-3 py-1.5 text-white disabled:opacity-60">
          Keep it there
        </button>
        <Link href={notice.weekHref} className="text-accent hover:underline">
          Find another time
        </Link>
      </div>
    </form>
  );
}
