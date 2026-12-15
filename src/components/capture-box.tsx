"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { captureToInbox } from "@/app/inbox/actions";

const OPEN_EVENT = "planner:open-capture";

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/** Header button that opens the capture box (also reachable with the N key or Ctrl/Cmd+K). */
export function OpenCaptureButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}
      className="hidden items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-muted hover:text-foreground sm:flex"
    >
      Capture
      <kbd className="rounded border border-line px-1 text-xs">N</kbd>
    </button>
  );
}

export function CaptureBox() {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  const show = useCallback(() => {
    setOpen(true);
    setNote(null);
    requestAnimationFrame(() => inputRef.current?.focus());
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const commandK = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k";
      const plainN = e.key.toLowerCase() === "n" && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(e.target);
      if (commandK || plainN) {
        e.preventDefault();
        show();
      }
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, show);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_EVENT, show);
    };
  }, [show]);

  function save(e: React.FormEvent) {
    e.preventDefault();
    const text = title;
    if (!text.trim()) return;
    startTransition(async () => {
      const result = await captureToInbox(text);
      if (result.ok) {
        setTitle("");
        setNote({ text: `Saved “${text.trim()}” to your Inbox.`, error: false });
        inputRef.current?.focus();
      } else {
        setNote({ text: result.message, error: true });
      }
    });
  }

  return (
    <>
      {/* Thumb-reachable button on small screens */}
      <button
        type="button"
        onClick={show}
        aria-label="Capture"
        className="fixed right-5 bottom-5 flex h-14 w-14 items-center justify-center rounded-full bg-accent text-3xl text-white shadow-lg sm:hidden"
      >
        +
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/20 px-4 pt-[15vh]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <form
            role="dialog"
            aria-label="Capture to Inbox"
            onSubmit={save}
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
            }}
            className="w-full max-w-lg rounded-2xl border border-line bg-card p-4 shadow-xl"
          >
            <input
              ref={inputRef}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What's on your mind?"
              aria-label="Title"
              maxLength={300}
              autoComplete="off"
              enterKeyHint="done"
              className="w-full bg-transparent text-lg outline-none placeholder:text-muted"
            />
            <div className="mt-3 flex items-center justify-between text-xs text-muted">
              <span aria-live="polite" className={note?.error ? "text-red-700" : ""}>
                {pending ? "Saving…" : (note?.text ?? "Enter to save · Esc to close")}
              </span>
              <button type="button" onClick={() => setOpen(false)} className="hover:text-foreground">
                Done
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
