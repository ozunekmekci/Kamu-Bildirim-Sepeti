@AGENTS.md
@HANDOFF.md

# Gemini / Antigravity Bootstrap (Kamu Bildirim Sepeti)

Canonical permanent directives live in `AGENTS.md`; live state lives in `HANDOFF.md`. Do not duplicate or diverge from them.

## Start of Session (Mandatory)
1. Follow `AGENTS.md` (Mandatory Agent Bootstrap, Product & Hard Rules, Architecture Map).
2. Read `HANDOFF.md` (including any `AUTO-SNAPSHOT` block), `.agents/skills/github-handoff/SKILL.md`, `docs/PROGRESS.md`, and `docs/ROADMAP.md`.
3. Verify disk truth with `git status --short && git log -n 5 --oneline` and `npm test && npm run lint`.
4. Honor `HANDOFF.md` Decisions & Constraints (brand: **Kamu Bildirim Sepeti** only, zero em-dash `\u2014`, priority: Phase 9/10 before Phase 8) and start Next Atomic Step #1.

## End of Session / Handoff (`<= 20%` quota or milestone)
Run the `github-handoff` flow: update `HANDOFF.md` (`<= 120` lines) + `docs/PROGRESS.md`, pass `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`, and `npm run build:worker`, commit cleanly (no `.env*`/secrets), and `git push origin main`.
