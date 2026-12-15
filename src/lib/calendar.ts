import "server-only";
import { calendarGatewayFor, type CalendarGateway } from "@/calendar-gateway";
import { demoCalendarEvents } from "@/demo/seed";
import { and, eq } from "drizzle-orm";
import { getAuth } from "./auth";
import { getDb, schema } from "./db";
import type { Workspace } from "./workspace";

/**
 * The calendar gateway for this workspace. Demo mode always gets the fake
 * (seeded for the week being viewed); only a real signed-in user reaches Google.
 */
export function calendarFor(workspace: Workspace, weekOf: Date): CalendarGateway {
  if (workspace.demo || !workspace.viewer.user) {
    return calendarGatewayFor({ demo: true, demoEvents: demoCalendarEvents(weekOf) });
  }
  const userId = workspace.viewer.user.id;
  return calendarGatewayFor({
    demo: false,
    getGoogleAccessToken: async () => {
      const db = await getDb();
      const [account] = await db
        .select({ id: schema.account.id })
        .from(schema.account)
        .where(and(eq(schema.account.userId, userId), eq(schema.account.providerId, "google")));
      if (!account) throw new Error("No Google account is connected.");
      const auth = await getAuth();
      // Refreshes with the stored refresh token when the access token has expired.
      const { accessToken } = await auth.api.getAccessToken({ body: { accountId: account.id, userId } });
      return accessToken;
    },
  });
}
