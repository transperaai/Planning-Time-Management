import { turnOnDemoMode } from "@/app/actions";
import { GoogleSignInButton } from "./google-sign-in-button";

export function SignInScreen({ googleReady }: { googleReady: boolean }) {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm text-center">
        <h1 className="text-4xl font-semibold tracking-tight">Planner</h1>
        <p className="mt-3 text-muted">Give everything a time, and protect what matters.</p>

        <div className="mt-10">
          <GoogleSignInButton disabled={!googleReady} />
          {!googleReady && (
            <p className="mt-3 text-sm text-muted">
              Google sign-in isn&apos;t connected on this copy of the app yet.
            </p>
          )}
        </div>

        <form action={turnOnDemoMode} className="mt-8">
          <button type="submit" className="text-sm text-accent underline-offset-4 hover:underline">
            Or try demo mode, no account needed
          </button>
        </form>
      </div>
    </main>
  );
}
