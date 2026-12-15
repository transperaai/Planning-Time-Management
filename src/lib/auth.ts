import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { getDb, schema } from "./db";

/** Google Calendar access: read every calendar's events, manage the app's own "Planned" calendar. */
export const GOOGLE_CALENDAR_SCOPES = [
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/calendar.app.created",
];

export function googleSignInConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

function baseURL(): string | undefined {
  if (process.env.BETTER_AUTH_URL) return process.env.BETTER_AUTH_URL;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL && process.env.VERCEL_ENV === "production") {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return undefined; // inferred from the request (local dev)
}

function secret(): string {
  const value = process.env.BETTER_AUTH_SECRET;
  if (value) return value;
  if (process.env.VERCEL_ENV === "production") {
    throw new Error("BETTER_AUTH_SECRET must be set in production.");
  }
  return "local-dev-secret-not-for-production-use-0000";
}

async function createAuth() {
  const db = await getDb();
  return betterAuth({
    baseURL: baseURL(),
    secret: secret(),
    database: drizzleAdapter(db, { provider: "pg", schema }),
    account: {
      // Keep Google tokens encrypted at rest; the refresh token powers background sync.
      encryptOAuthTokens: true,
    },
    socialProviders: googleSignInConfigured()
      ? {
          google: {
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
            scope: GOOGLE_CALENDAR_SCOPES,
            // Offline access gives a refresh token on first approval. Later sign-ins
            // don't force the consent screen, and the stored refresh token is kept.
            accessType: "offline",
            prompt: "select_account",
          },
        }
      : {},
    plugins: [nextCookies()],
  });
}

export type Auth = Awaited<ReturnType<typeof createAuth>>;

const globalForAuth = globalThis as unknown as { __auth?: Promise<Auth> };

export function getAuth(): Promise<Auth> {
  globalForAuth.__auth ??= createAuth().catch((error) => {
    globalForAuth.__auth = undefined;
    throw error;
  });
  return globalForAuth.__auth;
}
