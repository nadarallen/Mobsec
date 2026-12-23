# Mobsec — hardening plan (2026-12-17)

Express + BullMQ + MongoDB + MobSF backend, React/Vite frontend. Planned by Claude; built by
Antigravity (AG) and GitHub Copilot (CP). One milestone per run. **STOP after the milestone, do not
start the next, do not push.** One Conventional Commit per task; tick its checkbox in the same commit.
Branch: `t3/mobsec-<milestone>`. If that branch already exists and is not merged into `main`, do
nothing and report `STATUS: blocked — waiting for review`.

## Rules for every implementer
- AG only: before writing code, read `~/.gemini/config/plugins/ponytail/skills/ponytail/SKILL.md`
  and follow it at level full; say so in the report.
- Edit only the milestone's owned paths. No new dependency unless listed. No secrets in files or logs.
- Acceptance: `cd backend && npm ci && npm test` and `cd frontend && npm ci && npm run lint && npm run build`
  (from M1 / M0 onwards respectively), plus the milestone's own checks.
- Report in the 7-field format (STATUS / SUMMARY / CHANGES / VERIFICATION / DETAILS / DECISIONS NEEDED / RISKS).

## Flaws found (Claude skim, 2026-12-17)
F1 Hard-coded fallbacks: JWT secret `super-secret-jwt-key`, MobSF key `your-secret-api-key` (env.js, authController, authMiddleware, compose, dump_mobsf.js).
F2 `config.REDIS_URL` used in queues/scanQueue.js but never defined in config/env.js.
F3 No input validation on register/login: req.body values go straight into Mongo queries (NoSQL operator injection), duplicate-username error surfaces as 500.
F4 JWT lives 30 days, no revocation; token kept in localStorage (frontend AuthContext).
F5 Only global rate limit (100/15 min); no stricter limit on /api/auth; `cors()` allows every origin.
F6 Upload check trusts extension + client MIME only (no ZIP/APK magic bytes); multer 1.x (known CVEs, use 2.x); 500 MB limit.
F7 The worker runs inside the API process; there's no job timeout or retry policy, and errorMessage from MobSF is saved and returned raw.
F8 compose publishes mongo/redis/mobsf on 0.0.0.0 without auth; mobsf `:latest`; backend service commented out; no frontend/worker service.
F9 Debug scripts committed (dump.js, dump_mobsf.js, fetch_363.js, test_pdf.js, clear_db.js); seed.js creates user@gmail.com / `password`.
F10 Port mismatch (env.js 3000, server.js 3001); no tests, no backend lint, no CI.

## Milestones
### M0 — Repo hygiene (CP, parallel with M1)
Owned: backend/{dump.js,dump_mobsf.js,fetch_363.js,test_pdf.js,clear_db.js,seed.js}, frontend/.eslintrc*, frontend/src/** (lint fixes only), README.md
- [x] Delete the five debug scripts (F9).
- [x] seed.js: take SEED_EMAIL / SEED_PASSWORD from env, refuse to run when NODE_ENV=production or when they are unset.
- [x] Add a frontend ESLint config so `npm run lint` passes; fix only lint errors.
- [x] README: setup steps, required env vars, no default credentials.

### M1 — Secrets and auth hardening (AG, xhigh)
Owned: backend/config/**, backend/server.js, backend/controllers/authController.js, backend/middlewares/{authMiddleware,errorHandler}.js, backend/routes/authRoutes.js, backend/models/User.js, backend/package.json + lock, backend/tests/**, backend/.env.example, backend/vitest.config.*
New deps allowed: zod, vitest, supertest, mongodb-memory-server (dev).
- [x] env.js: one validated config (zod); JWT_SECRET (≥32 chars), MOBSF_API_KEY, MONGO_URI, REDIS_URL, CORS_ORIGINS required; process exits with a clear message when one is missing. Remove every hard-coded fallback (F1, F2). One PORT default (F10).
- [x] Split app.js (express app) from server.js (listen) so tests can import the app.
- [x] zod validation for register/login bodies: strings only, email format, password ≥ 10 chars (F3). Duplicate key → 409.
- [x] Auth limiter on /api/auth (e.g. 10/15 min); CORS allowlist from CORS_ORIGINS (F5).
- [x] JWT expiry 1h, algorithm pinned to HS256 on verify (F4, backend side).
- [x] errorHandler: no stack traces or internal messages outside development.
- [x] `npm test` (vitest + supertest + mongodb-memory-server) covers: register/login happy path, operator-injection body rejected, missing token, bad token, rate limit.

### M2 — Upload and scan pipeline (AG, high) — after M1 merged
Owned: backend/middlewares/uploadMiddleware.js, backend/controllers/scanController.js, backend/routes/scanRoutes.js, backend/queues/**, backend/services/**, backend/utils/**, backend/models/Scan.js, backend/worker.js, backend/tests/**, backend/package.json + lock
- [ ] multer 2.x; verify ZIP magic bytes (`PK\x03\x04`) and the presence of AndroidManifest.xml before queuing; size limit from env, default 150 MB (F6).
- [ ] Move the Worker to backend/worker.js (its own process); job timeout, 2 retries with backoff, removeOnComplete (F7).
- [ ] Store a safe, generic errorMessage for users; log the detail server-side.
- [ ] Validate :id as an ObjectId (400 otherwise); keep the ownership checks and add tests that user B can't read or download user A's scan.
- [ ] Report download: resolve inside UPLOAD_DIR and reject anything that escapes it.
- [ ] MobSF client: timeouts, no key in logs; unit tests with mocked axios.

### M3 — Containers and infra (AG, high) — after M2 merged
Owned: docker-compose.yml, backend/Dockerfile, backend/.dockerignore, frontend/Dockerfile, frontend/nginx.conf, frontend/.dockerignore, .env.example
- [ ] Multi-stage, non-root images; npm ci --omit=dev; healthchecks.
- [ ] compose: api, worker, frontend (nginx serving the build and proxying /api), mongo and redis with auth, MobSF pinned to a version tag; only the frontend port published (F8).
- [ ] All secrets from .env (no `:-default` secrets). `docker compose config` must pass.

### M4 — Frontend auth and dependency refresh (CP) — after M1 merged
Owned: frontend/**, backend/package.json + lock (version bumps only)
- [ ] Handle 401 globally (logout and redirect); show the session-expired state; keep token handling in AuthContext only (F4, client side). Note in README that localStorage keeps tokens readable by any XSS; moving to httpOnly cookies is a later decision.
- [ ] `npm audit --omit=dev` shows no high or critical issues in either package; React Router / Vite / axios on current minors.

### M5 — CI (CP) — only after the user approves adding CI
Owned: .github/workflows/ci.yml
- [ ] Jobs: backend lint + test, frontend lint + build, npm audit (high), gitleaks.
