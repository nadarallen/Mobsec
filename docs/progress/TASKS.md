# Tasks & Project State — mobsec

_Owner: coordinator. Read this first in every session. Detail goes in linked files; keep this one short._

## Handoff
- **Goal right now:** Land PR #3 (`t3/mobsec-m0-m1-on-main`).
- **Last verified state:** 2026-12-25. Re-review `docs/progress/reviews/pr3-rereview.md` approved `0f5e799` with minor fixes; its N1 to N6 are fixed. Backend 20 node:test + 82 vitest pass; frontend lint and build pass. The GitHub Actions run is untested.
- **Next action:** Allen's OK to push, then confirm CI. `react-router-dom` upgrade to 7.x is done on branch `t3/mobsec-react-router`, waiting for approval to push.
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
