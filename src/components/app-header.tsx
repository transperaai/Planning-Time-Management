import Link from "next/link";
import { turnOffDemoMode, turnOnDemoMode } from "@/app/actions";
import { OpenCaptureButton } from "./capture-box";
import { NavLink } from "./nav-link";
import { SignOutButton } from "./sign-out-button";

type Props = {
  user: { name: string; email: string } | null;
  demo: boolean;
  inboxCount: number;
  wide?: boolean;
};

export function AppHeader({ user, demo, inboxCount, wide = false }: Props) {
  return (
    <header className="border-b border-line bg-card">
      <div className={`mx-auto flex w-full items-center justify-between gap-4 px-6 py-3 ${wide ? "max-w-6xl" : "max-w-4xl"}`}>
        <nav className="flex items-center gap-5">
          <Link href="/" className="font-semibold tracking-tight">
            Planner
          </Link>
          <NavLink href="/inbox">
            Inbox
            {inboxCount > 0 && (
              <span className="ml-1.5 rounded-full bg-accent-soft px-1.5 py-0.5 text-xs text-accent" aria-label={`${inboxCount} waiting`}>
                {inboxCount}
              </span>
            )}
          </NavLink>
          <NavLink href="/week">Week</NavLink>
          <NavLink href="/plan">Plan</NavLink>
          <NavLink href="/review">Review</NavLink>
          <NavLink href="/ritual">Ritual</NavLink>
          <NavLink href="/quote">Quote</NavLink>
          <NavLink href="/someday">Someday</NavLink>
          <NavLink href="/boundaries">Boundaries</NavLink>
        </nav>
        <div className="flex items-center gap-4 text-sm">
          <OpenCaptureButton />
          <form action={demo ? turnOffDemoMode : turnOnDemoMode}>
            <button
              type="submit"
              role="switch"
              aria-checked={demo}
              className="flex items-center gap-2 text-muted hover:text-foreground"
            >
              <span
                aria-hidden
                className={`relative inline-block h-5 w-9 rounded-full transition ${demo ? "bg-accent" : "bg-line"}`}
              >
                <span
                  className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${demo ? "left-[18px]" : "left-0.5"}`}
                />
              </span>
              <span className="hidden sm:inline">Demo mode</span>
              <span className="sr-only sm:hidden">Demo mode</span>
            </button>
          </form>
          {user ? (
            <>
              <span className="hidden md:inline" title={user.email}>
                {user.name}
              </span>
              <SignOutButton />
            </>
          ) : null}
        </div>
      </div>
    </header>
  );
}
