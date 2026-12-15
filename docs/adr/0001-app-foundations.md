# 1. App foundations

Date: 2026-12-15 · Status: accepted

## Context

The spec (#2) fixes the stack: Next.js on Vercel, Neon Postgres, Better Auth with Google, Google Calendar, single user. Ticket 01 (#3) sets up the shell that every later ticket builds on.

## Decisions

- **Next.js 16 App Router, without Cache Components.** Every page is personal and reads the session at request time, so the prerendered shell would hold almost nothing. Plain dynamic rendering keeps the code simple. Revisit if pages feel slow.
- **Drizzle ORM over Postgres.** Production uses Neon via `DATABASE_URL`, migrated by `scripts/migrate.mjs` before `next build`. Without `DATABASE_URL` (local dev, CI, Playwright) the app uses PGlite, an embedded Postgres in `.data/`, migrated on first use. Same SQL, no database to install.
- **Better Auth, Google only.** Scopes: `calendar.readonly` (busy time from every calendar) and `calendar.app.created` (create and manage only the app's own "Planned" calendar). `access_type=offline` gives a refresh token on first approval; we don't force `prompt=consent`, so later sign-ins don't re-ask, and Better Auth keeps the stored refresh token when Google doesn't send a new one. OAuth tokens are encrypted at rest.
- **Two seams.** `src/planning-engine` is pure (no I/O, time zone passed in) and holds every time rule. `src/calendar-gateway` is the only door to a calendar, with a Google implementation and an in-memory fake.
- **Demo mode is a cookie, not a user.** Turning it on sets `ptm_demo` to a random workspace id. Demo mode always gets the fake gateway, so it can't reach Google. It works signed out too, so the app can be checked before Google credentials exist and on Vercel preview URLs (which Google OAuth can't redirect to).
