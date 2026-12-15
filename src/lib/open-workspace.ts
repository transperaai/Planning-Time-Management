import "server-only";
import { syncPlannedQuietly } from "./sync";
import { requireWorkspace, type Workspace } from "./workspace";

/**
 * For pages: the current workspace, after pulling in anything changed on the
 * Planned calendar in Google since last time, so the page shows the truth.
 */
export async function openWorkspace(): Promise<Workspace> {
  const workspace = await requireWorkspace();
  await syncPlannedQuietly(workspace);
  return workspace;
}
