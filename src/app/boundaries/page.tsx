import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { BoundariesEditor } from "@/components/boundaries-editor";
import { CapacityEditor } from "@/components/capacity-editor";
import { BufferSuggestionPanel } from "@/components/buffer-suggestion-panel";
import { MinimumsEditor } from "@/components/minimums-editor";
import { RitualReminderEditor } from "@/components/ritual-reminder-editor";
import { DateTime } from "luxon";
import { getBoundaries } from "@/lib/boundaries";
import { getCapacitySettings } from "@/lib/capacity";
import { getMinimums } from "@/lib/protected";
import { bookedRitualReminder, getRitualReminder } from "@/lib/ritual";
import { openWorkspace } from "@/lib/open-workspace";

export const metadata: Metadata = { title: "Boundaries · Planner" };

export default async function BoundariesPage() {
  const workspace = await openWorkspace();
  const [template, capacity, minimums, reminder, booked] = await Promise.all([
    getBoundaries(workspace.ownerId),
    getCapacitySettings(workspace.ownerId),
    getMinimums(workspace.ownerId),
    getRitualReminder(workspace.ownerId),
    bookedRitualReminder(workspace.ownerId),
  ]);
  const bookedLabel =
    booked && booked > new Date()
      ? DateTime.fromJSDate(booked, { zone: template.timeZone }).toFormat("cccc d LLLL, h:mma").replace(":00", "").replace("AM", "am").replace("PM", "pm")
      : null;
  return (
    <AppShell workspace={workspace}>
      <h1 className="text-3xl font-semibold tracking-tight">Boundaries</h1>
      <p className="mt-1 text-muted">
        The shape of your week. Work only gets planned in the green; everything else is protected.
      </p>
      <BoundariesEditor saved={template} previewAt={new Date().toISOString()} />
      <CapacityEditor saved={capacity} />
      <BufferSuggestionPanel ownerId={workspace.ownerId} />
      <MinimumsEditor saved={minimums} />
      <RitualReminderEditor saved={reminder} booked={bookedLabel} />
    </AppShell>
  );
}
