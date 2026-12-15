import "server-only";
import { cookies, headers } from "next/headers";
import { getAuth } from "./auth";

export const DEMO_COOKIE = "ptm_demo";

export type Viewer = {
  /** The signed-in Google user, if any. */
  user: { id: string; name: string; email: string; image: string | null } | null;
  /** Set while demo mode is on. Demo data is keyed by this id and never touches Google. */
  demo: { workspaceId: string } | null;
};

export async function getViewer(): Promise<Viewer> {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  const demoId = (await cookies()).get(DEMO_COOKIE)?.value;
  return {
    user: session
      ? {
          id: session.user.id,
          name: session.user.name,
          email: session.user.email,
          image: session.user.image ?? null,
        }
      : null,
    demo: demoId ? { workspaceId: demoId } : null,
  };
}
