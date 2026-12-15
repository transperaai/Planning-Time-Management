import "server-only";
import { redirect } from "next/navigation";
import { getViewer, type Viewer } from "./viewer";

/** Whose data a request reads and writes. Demo mode wins over a signed-in user. */
export type Workspace = { ownerId: string; demo: boolean; viewer: Viewer };

export function ownerIdFor(viewer: Viewer): string | null {
  if (viewer.demo) return `demo:${viewer.demo.workspaceId}`;
  if (viewer.user) return viewer.user.id;
  return null;
}

/** The current workspace, or a redirect to the sign-in screen if there isn't one. */
export async function requireWorkspace(): Promise<Workspace> {
  const viewer = await getViewer();
  const ownerId = ownerIdFor(viewer);
  if (!ownerId) redirect("/");
  return { ownerId, demo: Boolean(viewer.demo), viewer };
}
