# Planning & Time Management

@AGENTS.md

A personal time-budgeting app for Austin (single user). Spec: issue #2; tickets #3–#20. See `README.md` for commands and layout, `GLOSSARY.md` for domain words, `docs/adr/` for decisions.

## Working rules

- One small PR per ticket, each QA-able in about 10 minutes against the ticket's "How it should feel" story. Put that story and a short QA path in the PR body.
- All time rules go in `src/planning-engine` (pure, unit tested, time zone explicit). All calendar access goes through `src/calendar-gateway`; demo mode must only ever use the fake.
- Before pushing: `npm run lint && npm run typecheck && npm test && npm run test:e2e`.
- Tone in the UI: kind, plain words, never punishing.

## Agent skills

### Issue tracker

Issues are tracked in this repo's GitHub Issues (`transperaai/planning-time-management`), via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` plus `docs/adr/` at the repo root. See `docs/agents/domain.md`.
