# Tasks & Project State — mobsec

_Owner: coordinator. Read this first in every session. Detail goes in linked files; keep this one short._

## Handoff
- **Goal right now:** M4 (expired sessions, dependency refresh) on branch `t3/mobsec-m4`, on top of M2 (`317ea80`). M3 is on `t3/mobsec-m2`; the two branches are not combined yet.
- **Last verified state:** 2026-12-28, `c0bc03d`. Backend 20 node:test + 114 vitest pass; frontend lint and build pass; browser check of sign-in, expired session and return path against a mocked API passes. Review: PASS, no findings (`docs/progress/reviews/`). GitHub CI has not run.
- **Audit (`npm audit --omit=dev`):** frontend 0. Backend 3 moderate (cron-parser and uuid through BullMQ 4); clearing them needs BullMQ 6, a major upgrade.
- **Next action:** Allen's decisions: BullMQ 6, and pushing. Then combine M3 and M4.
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
