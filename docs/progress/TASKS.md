# Tasks & Project State — mobsec

_Owner: coordinator. Read this first in every session. Detail goes in linked files; keep this one short._

## Handoff
- **Goal right now:** M2 and M3 on `t3/mobsec-m2`, M4 on `t3/mobsec-m4` (from M2, with the react-router 7 upgrade). Neither is merged.
- **Last verified state (2026-12-28):** M3 at `1c63bb1`. All images build and run without root; the stack starts with only the frontend port published on 127.0.0.1; compose refuses missing secrets; MongoDB and Redis refuse access without a password. Sign-in, an APK upload through nginx and the worker picking up the scan were checked live. M3 review: `docs/progress/reviews/m3-containers.md`, PASS; its three minor findings are fixed in `1c63bb1`.
- **UNVERIFIED:** the MobSF container and a scan with the real MobSF; the fixes after the M3 review were not reviewed again; GitHub CI.
- **Next action:** owner's OK to push and merge M3 and M4. M5 (CI jobs) needs the owner's yes.
- **Follow-ups:** in production the API and worker log only to files, which the containers keep in memory, so `docker compose logs` shows nothing and the logs go away on a restart. Log to standard output in production.
- **Blockers:** none. Open for the owner: set a fresh MobSF key and JWT secret wherever the old placeholders were used, and delete users made by the old seed.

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
