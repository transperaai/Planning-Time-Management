import { CalendarDays, Shield, Sparkles, Target } from "lucide-react";
import { turnOnDemoMode } from "@/app/actions";
import { GoogleSignInButton } from "./google-sign-in-button";

const POINTS = [
  { icon: Target, title: "Plan from what matters", text: "Outcomes, then Projects, then the next small Task." },
  { icon: CalendarDays, title: "Give everything a time", text: "Drag Tasks onto your real Google Calendar week." },
  { icon: Shield, title: "Protect your evenings", text: "Boundaries, play and quiet time stay off limits." },
  { icon: Sparkles, title: "Decide next week on Friday", text: "A 30 minute Ritual so Monday starts calm." },
];

export function SignInScreen({ googleReady }: { googleReady: boolean }) {
  return (
    <main className="grid flex-1 md:grid-cols-2">
      <section className="hidden flex-col justify-between bg-accent p-12 text-white md:flex">
        <p className="flex items-center gap-2 font-semibold tracking-tight">
          <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/15">
            <CalendarDays size={16} />
          </span>
          Planner
        </p>
        <ul className="max-w-md space-y-6">
          {POINTS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-4">
              <span aria-hidden className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10">
                <Icon size={18} />
              </span>
              <span>
                <span className="block font-medium">{title}</span>
                <span className="text-sm text-white/75">{text}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="text-sm text-white/60">A calm, honest week. One person, one calendar.</p>
      </section>

      <section className="flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-sm text-center">
          <h1 className="text-4xl font-semibold tracking-tight">Planner</h1>
          <p className="mt-3 text-muted">Give everything a time, and protect what matters.</p>

          <div className="mt-10 rounded-2xl border border-line bg-card p-6 shadow-card">
            <GoogleSignInButton disabled={!googleReady} />
            {!googleReady && (
              <p className="mt-3 text-sm text-muted">Google sign-in isn&apos;t connected on this copy of the app yet.</p>
            )}
            <p className="mt-4 text-xs text-muted">Planner reads your calendars and only writes to its own Planned calendar.</p>
          </div>

          <form action={turnOnDemoMode} className="mt-8">
            <button type="submit" className="text-sm text-accent underline-offset-4 hover:underline">
              Or try demo mode, no account needed
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}
