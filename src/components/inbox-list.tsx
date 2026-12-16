"use client";

import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { deleteFromInbox } from "@/app/inbox/actions";
import { StatusBadge } from "./status-badge";

type Item = { id: string; title: string; createdAt: string; detail: string | null };

function ago(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

export function InboxList({ items }: { items: Item[] }) {
  const [visible, removeOptimistically] = useOptimistic(items, (current, id: string) =>
    current.filter((i) => i.id !== id),
  );
  const [, startTransition] = useTransition();

  if (visible.length === 0) {
    return (
      <div className="mt-8 rounded-2xl border border-dashed border-line bg-card/60 px-6 py-12 text-center">
        <p className="text-lg">Inbox zero.</p>
        <p className="mt-1 text-muted">Your head is clear.</p>
      </div>
    );
  }

  return (
    <ul className="mt-6 divide-y divide-line rounded-2xl border border-line bg-card shadow-card" aria-label="Inbox items">
      {visible.map((item) => (
        <li key={item.id} className="group flex items-center justify-between gap-3 px-5 py-3">
          <Link href={`/tasks/${item.id}`} className="min-w-0 break-words hover:text-accent">
            {item.title}
            {item.detail && <span className="text-sm text-muted"> · {item.detail}</span>}
          </Link>
          <span className="flex shrink-0 items-center gap-3 text-sm text-muted">
            <StatusBadge status="inbox" />
            <time dateTime={item.createdAt} suppressHydrationWarning>
              {ago(item.createdAt)}
            </time>
            <button
              type="button"
              aria-label={`Delete ${item.title}`}
              title="Delete"
              onClick={() =>
                startTransition(async () => {
                  removeOptimistically(item.id);
                  await deleteFromInbox(item.id);
                })
              }
              className="rounded px-1.5 text-lg leading-none opacity-60 hover:bg-line hover:opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
            >
              ×
            </button>
          </span>
        </li>
      ))}
    </ul>
  );
}
