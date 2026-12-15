import { AppHeader } from "@/components/app-header";
import { DemoBanner } from "@/components/demo-banner";
import { DemoWeek } from "@/components/demo-week";
import { SignInScreen } from "@/components/sign-in-screen";
import { greetingFor } from "@/lib/greeting";
import { googleSignInConfigured } from "@/lib/auth";
import { getViewer } from "@/lib/viewer";

export default async function HomePage() {
  const viewer = await getViewer();

  if (!viewer.user && !viewer.demo) {
    return <SignInScreen googleReady={googleSignInConfigured()} />;
  }

  const firstName = viewer.user?.name.split(" ")[0];
  const greeting = greetingFor(new Date());

  return (
    <>
      {viewer.demo && <DemoBanner />}
      <AppHeader user={viewer.user} demo={Boolean(viewer.demo)} />
      <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-10">
        <h1 className="text-3xl font-semibold tracking-tight">
          {greeting}
          {firstName ? `, ${firstName}` : ""}.
        </h1>
        {viewer.demo ? (
          <>
            <p className="mt-2 text-muted">
              This is a made-up week to play with. Change anything; it&apos;s all pretend.
            </p>
            <DemoWeek />
          </>
        ) : (
          <div className="mt-10 rounded-2xl border border-dashed border-line bg-card/60 px-6 py-12 text-center">
            <p className="text-lg">Nothing here yet, and that&apos;s fine.</p>
            <p className="mt-2 text-muted">
              Your Inbox, Plan and Week will appear here as they&apos;re built.
            </p>
          </div>
        )}
      </main>
    </>
  );
}
