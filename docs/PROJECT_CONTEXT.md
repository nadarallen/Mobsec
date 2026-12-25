# Project context — mobsec

The concise, always-current knowledge base for agents. **Keep it ≤ 80 lines.** Read it before
exploring code; update it in the same change that alters what it describes. Details belong in
`docs/ARCHITECTURE.md`, `docs/API_CONTRACTS.md` and `docs/decisions/`; link, don't copy.

_Last reviewed: 2026-12-25_

## Purpose
Web dashboard that scans Android APKs with MobSF and shows a score, findings and a PDF summary.

## Architecture
- React/Vite frontend (`frontend/src`) calls relative `/api`; the dev server proxies to the API.
- Express API (`backend/server.js`), MongoDB for users and scans.
- BullMQ worker on Redis (`backend/queues/scanQueue.js`, inside the API process) calls MobSF.

## Stack and key dependencies
- Node.js 22.24 (`.nvmrc`), Express, Mongoose (MongoDB), BullMQ + ioredis (Redis), Zod (`backend/config/env.js`), PDFKit, Winston, Helmet, `express-rate-limit`.
- React 18, Vite, Tailwind CSS, Recharts (`frontend/src`).
- MobSF `v4.7.1` in `docker-compose.yml` (ports bound to `127.0.0.1`); score is `appsec.security_score`, code findings are in `code_analysis.findings`.

## Conventions
- Settings come from `backend/config/env.js`; secrets have no fallback, and the old public
  placeholders are refused (startup fails).
- `PORT` (default 3001) is read by both the API and the Vite proxy.
- Settings: `MONGO_URI`, `REDIS_URL` and `CORS_ORIGINS` are required too (M1), and `JWT_SECRET` must be at least 32 characters.
- Tests: `node:test` in `backend/tests/*-test.js` and vitest in `backend/tests/*.test.js`; `npm test` runs both. Conventional Commits.

## Commands
- Setup: `cd backend && npm ci && cd ../frontend && npm ci`
- Test: `cd backend && npm test` (no root package.json; `npm ci` in `backend/` and `frontend/`)
- All checks: `~/Projects/.workspace/quality/quality.sh .`

## Important decisions
None recorded as ADRs yet.

## Known pitfalls
- Every `docker compose` command needs `--env-file backend/.env` (or an exported `MOBSF_API_KEY`).
