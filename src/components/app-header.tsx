import { turnOffDemoMode, turnOnDemoMode } from "@/app/actions";
import { SignOutButton } from "./sign-out-button";

type Props = {
  user: { name: string; email: string } | null;
  demo: boolean;
};

export function AppHeader({ user, demo }: Props) {
  return (
    <header className="border-b border-line bg-card">
      <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-4 px-6 py-3">
        <span className="font-semibold tracking-tight">Planner</span>
        <div className="flex items-center gap-4 text-sm">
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
              Demo mode
            </button>
          </form>
          {user ? (
            <>
              <span className="hidden sm:inline" title={user.email}>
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
