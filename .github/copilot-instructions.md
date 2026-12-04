# GitHub Copilot Instructions (Kamu Bildirim Sepeti)

This repository uses a single source of truth for all AI agents:
- Permanent rules, architecture, and verification gates: `AGENTS.md`
- Live deployment state, settled decisions, and Next Atomic Step #1: `HANDOFF.md`
- Cross-agent GitHub wrap-up/resume protocol: `.agents/skills/github-handoff/SKILL.md`

## Mandatory Workflow
1. Read `AGENTS.md` and `HANDOFF.md` before proposing or making changes.
2. Read `docs/PROGRESS.md` and `docs/ROADMAP.md` when planning milestone work.
3. Respect hard rules: brand is **Kamu Bildirim Sepeti** only, zero em-dash (`\u2014`) in UI/docs/copy, no `node:*` imports in Edge/Worker code (`src/modules/**`, `src/app/**`), and priority order Phase 9/10 before Phase 8.
4. Verify changes with `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`, and `npm run build:worker` before committing, and update `HANDOFF.md` + `docs/PROGRESS.md` on milestone handoffs.
