# Planner

A personal time-budgeting app: brain-dump everything, give it time, put it on Google Calendar, and protect sleep, evenings, faith and fun from over-commitment. Spec: issue #2.

## Run it locally

```sh
npm install
npm run dev        # http://localhost:3000
```

No setup needed: without `DATABASE_URL` it uses an embedded database in `.data/`, and "Try demo mode" works without Google. To sign in with Google locally, copy `.env.example` to `.env.local` and fill it in.

## Checks

```sh
npm run lint
npm run typecheck
npm test           # unit tests (planning engine, calendar gateway)
npm run test:e2e   # Playwright, demo mode, against a production build
```

## Layout

- `src/planning-engine/`: pure time rules, no I/O. The main test seam.
- `src/calendar-gateway/`: the only door to a calendar. Google and an in-memory fake.
- `src/demo/`: seeded data for demo mode.
- `src/lib/`: auth (Better Auth), database (Drizzle), viewer/session helpers.
- `drizzle/`: SQL migrations (`npm run db:generate` after changing `src/lib/db/schema.ts`).
- `docs/adr/`: decisions. `GLOSSARY.md`: domain words.
