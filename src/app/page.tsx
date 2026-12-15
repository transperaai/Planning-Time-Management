import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { DemoWeek } from "@/components/demo-week";
import { SignInScreen } from "@/components/sign-in-screen";
import { googleSignInConfigured } from "@/lib/auth";
import { greetingFor } from "@/lib/greeting";
import { getViewer } from "@/lib/viewer";
import { ownerIdFor } from "@/lib/workspace";

export default async function HomePage() {
  const viewer = await getViewer();
  const ownerId = ownerIdFor(viewer);

  if (!ownerId) {
    return <SignInScreen googleReady={googleSignInConfigured()} />;
  }

  const firstName = viewer.user?.name.split(" ")[0];
  const greeting = greetingFor(new Date());

  return (
    <AppShell workspace={{ ownerId, demo: Boolean(viewer.demo), viewer }}>
      <h1 className="text-3xl font-semibold tracking-tight">
        {greeting}
        {firstName ? `, ${firstName}` : ""}.
      </h1>
      {viewer.demo ? (
        <>
          <p className="mt-2 text-muted">
            This is a made-up week to play with. Change anything; it&apos;s all pretend.
          </p>
          <DemoWeek ownerId={ownerId} />
        </>
      ) : (
        <div className="mt-10 rounded-2xl border border-dashed border-line bg-card/60 px-6 py-12 text-center">
          <p className="text-lg">Nothing here yet, and that&apos;s fine.</p>
          <p className="mt-2 text-muted">
            Press <kbd className="rounded border border-line px-1 text-sm">N</kbd> to drop a thought into your{" "}
            <Link href="/inbox" className="text-accent hover:underline">
              Inbox
            </Link>
            .
          </p>
        </div>
      )}
    </AppShell>
  );
}
