import { pretendGoogleChangeAction } from "@/app/week/actions";

export type PretendBlock = { taskId: string; title: string; when: string };

/** Demo only: lets you try the Google side of two-way sync without a real calendar. */
export function PretendGooglePanel({ blocks }: { blocks: PretendBlock[] }) {
  return (
    <details className="mt-8 rounded-2xl border border-demo-line bg-demo/40 px-5 py-4 text-sm">
      <summary className="cursor-pointer font-medium">Pretend you changed it in Google Calendar</summary>
      <p className="mt-2 text-muted">
        In real use you&apos;d do this in the Google Calendar app. The planner notices next time you open it.
      </p>
      {blocks.length === 0 ? (
        <p className="mt-3">Nothing is scheduled this week yet. Drag a Ready Task onto the week first.</p>
      ) : (
        <ul className="mt-3 space-y-2" aria-label="Scheduled blocks in pretend Google">
          {blocks.map((b) => (
            <li key={b.taskId} className="flex flex-wrap items-center gap-2">
              <span className="min-w-48 flex-1">
                <span className="font-medium">{b.title}</span> <span className="text-muted">{b.when}</span>
              </span>
              <form action={pretendGoogleChangeAction.bind(null, b.taskId, "next-day")}>
                <button className="rounded-lg border border-line bg-white px-2.5 py-1 hover:border-accent" aria-label={`Move ${b.title} to the next day in Google`}>
                  Move to next day
                </button>
              </form>
              <form action={pretendGoogleChangeAction.bind(null, b.taskId, "evening")}>
                <button className="rounded-lg border border-line bg-white px-2.5 py-1 hover:border-accent" aria-label={`Move ${b.title} to 8pm in Google`}>
                  Move to 8pm
                </button>
              </form>
              <form action={pretendGoogleChangeAction.bind(null, b.taskId, "delete")}>
                <button className="rounded-lg border border-line bg-white px-2.5 py-1 hover:border-accent" aria-label={`Delete ${b.title} in Google`}>
                  Delete
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
