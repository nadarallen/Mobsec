# Tasks & Project State — mobsec

_Owner: coordinator. Read this first in every session. Detail goes in linked files; keep this one short._

## Handoff
- **Goal right now:** Harden the prototype (`docs/plans/IMPLEMENTATION_PLAN.md`).
- **Last verified state:** 2026-12-22, main rebased onto origin/main. Secrets fail closed, API port aligned. QA review fixes applied (`docs/progress/reviews/secrets-hardening.md`). `cd backend && npm test` 20/20; frontend build passes; not pushed.
- **Next action:** Review unmerged `t3/mobsec-M0` and `t3/mobsec-M1`, which now overlap main (below).
- **Merge notes:** M1: `env.js` (zod version; it defaults PORT to 3000, keep 3001), auth files, `server.js`, `package.json` test script (vitest ignores `*-test.js`: port these tests or keep both), `.env.example`. M0: take its deletion of the debug scripts; in `seed.js` keep main's version (`config.MONGO_URI`, message-only error log). M1's `vitest.config.js` line 11 trips gitleaks.
- **Blockers:** none. Open: set a fresh MobSF key and JWT secret wherever the old placeholders were used, and delete users made by the old seed.

## Board
| ID | Task | Owner role | Owned paths | Status | Branch / result |
|---|---|---|---|---|---|
| T-001 | Requirements and brief | coordinator | docs/REQUIREMENTS.md, docs/PROJECT_BRIEF.md | todo | — |
| T-002 | Research the stack options for the main technical choices | researcher → critic | docs/research/ | todo | — |
| T-003 | Write the architecture ADR and the module ownership table | architect | docs/ARCHITECTURE.md, docs/decisions/, AGENTS.md#ownership (proposal) | todo | — |
| T-004 | Fail closed on missing secrets, remove built-in credentials, align API port | backend-dev | backend/, frontend/vite.config.js, README.md, docs/ | review | main (local); review fixes applied |

Status values: todo · in progress · review · done · blocked · pending user approval

## Done
| ID | Task | Result |
|---|---|---|
| T-005 | Remove the secret fallbacks in docker-compose.yml | compose uses `:?`; `backend/tests/compose-test.js` |
