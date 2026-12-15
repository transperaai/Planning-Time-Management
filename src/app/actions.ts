"use server";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { seedDemoWorkspace } from "@/demo/seed-workspace";
import { DEMO_COOKIE } from "@/lib/viewer";

export async function turnOnDemoMode() {
  const workspaceId = randomUUID();
  await seedDemoWorkspace(`demo:${workspaceId}`);
  (await cookies()).set(DEMO_COOKIE, workspaceId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect("/");
}

export async function turnOffDemoMode() {
  (await cookies()).delete(DEMO_COOKIE);
  redirect("/");
}
