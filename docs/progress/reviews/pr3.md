# Review: PR #3 (M0 + M1 hardening, CI, upgrades, upload errors)

Reviewed `origin/main..593c934` on branch `t3/mobsec-m0-m1-on-main`, 2026-12-25.
**Verdict: reject.** The server does not start. Fix B1 and re-review; M1 to M4 should be fixed before merge.

## How it was checked

- `cd backend && npm test`: 20 node:test pass, 18 vitest pass, 0 failures (they pass despite B1).
- `node --check` on every backend source file: only `config/db.js` fails.
- `node server.js` with valid dummy settings: SyntaxError.
- End-to-end run on a scratch copy of the backend with only the duplicate import removed, using throwaway
  MongoDB 7 and Redis 7.4 containers (removed afterwards) and a stub MobSF. Register, upload, scan, PDF
  download, ownership checks and error cases were exercised.
- `npm audit` in both packages. The frontend was not opened in a browser.
- Coordinator results accepted and not re-run: frontend lint and build, gitleaks.

## Blocker

### B1. `backend/config/db.js:2,4`: duplicate `config` import, the API cannot start
- Reproduced: yes. `SyntaxError: Identifier 'config' has already been declared`.
- Cause: the merge `a6e684a` combined the import that each side had added.
- Effect: `npm start`, `npm run dev` and the Docker image all crash at load.
- Why it was missed: tests import `app.js`, never `server.js` or `config/db.js`; the seed tests do not load
  `db.js`; CI has no start or syntax check; frontend lint does not cover the backend.
- Fix: delete line 4. Add a test that starts the real entry point:
  ```js
  // backend/tests/server.test.js (proposed; fails today)
  it.each(['server.js', 'config/db.js'])('%s parses', (file) => {
      const r = spawnSync(process.execPath, ['--check', file], { cwd: backendDir });
      expect(r.status).toBe(0);
  });
  ```
  Better still, a CI step that starts `server.js` against MongoDB and Redis services and calls `/api/health`.

## Major

### M1. Dashboard polling exhausts the API rate limit, and an expired session looks like an empty account
`backend/app.js:21-28`, `frontend/src/pages/Dashboard.jsx:25-48`, `frontend/src/context/AuthContext.jsx:12-19`,
`backend/controllers/authController.js:39-44`
- Polling every 5 s is 180 requests per 15 min; the limit is 100. A scan longer than about 8 minutes gets
  429, the `catch` does not reschedule, and the dashboard stops updating. Uploads are refused too until the
  window resets. 429 behaviour reproduced; the timing is arithmetic.
- This PR shortens the JWT from 30 days to 1 h, but the frontend keeps the stored token and has no 401
  handling. After an hour the user appears signed in and sees "No scans found". Read from code, not run.
- Fix: separate, higher limit (or per-user key) for the status GETs; back off and keep polling on errors;
  log out and redirect on 401.

### M2. Rate limiters are keyed on the proxy address behind any proxy
`backend/app.js:19-28`, `backend/routes/authRoutes.js:6-14`
- No `trust proxy` setting. Behind a reverse proxy (or the Vite dev proxy) every user shares one bucket, so
  10 sign-in attempts by anyone lock sign-in for everyone for 15 minutes.
- Reproduced: requests with differing forwarded addresses counted against one limit.
- Fix: a validated `TRUST_PROXY` setting (hop count, default off) applied with `app.set('trust proxy', n)`.
  Do not set it to `true`.
- Proposed test: with one trusted hop, exhaust one forwarded address and expect another still to be served.

### M3. Stack traces and internal messages are returned by default
`backend/config/env.js` (`NODE_ENV` default `development`), `backend/middlewares/errorHandler.js:26,56-61`,
`backend/Dockerfile`
- `NODE_ENV` defaults to `development` and the Dockerfile does not set it, so a container or bare
  `npm start` without it sends stack traces with server paths to clients.
- Reproduced: a malformed request returned HTTP 500 with a full stack and absolute paths.
- Also: an incomplete multipart body is a client error but returns 500 in any mode.
- Fix: default to `production` (or expose details only when explicitly `development`), add
  `ENV NODE_ENV=production` to the Dockerfile, and map multipart parse errors to 400.
- Proposed test: run the handler with `NODE_ENV` unset and assert there is no `stack` in the body.

### M4. Incomplete uploads are left on disk
`backend/middlewares/uploadMiddleware.js:14-66`, `backend/middlewares/errorHandler.js:22-24`, `multer@1.4.5-lts.2`
- When a client disconnects or sends an incomplete body, the partial file stays in `UPLOAD_DIR`. `req.file`
  is not set, so no cleanup runs. An account holder can fill the disk, and registration is open.
- Reproduced: two partial files remained after one aborted and one incomplete upload.
- multer 1.x is deprecated by its maintainers for known vulnerabilities (`npm view` deprecation notice);
  `npm audit` does not list it.
- Related: `limits` sets only `fileSize`; 200 extra text fields were accepted (reproduced).
- Fix: upgrade to multer 2.x, set `limits: { fileSize, files: 1, fields: 0, parts: 1 }` (verify `parts`
  against the chosen version), and sweep old files in `UPLOAD_DIR`.
- Proposed test: send a truncated multipart body and assert the upload directory is empty and status is 400.

### M5. Score and code findings do not match MobSF's JSON report (pre-existing, not from this PR)
`backend/services/mobsfService.js:77-91`, `backend/services/pdfService.js` (section C)
- In current MobSF source, `report_json` returns before the `appsec` block is added and has no top-level
  `security_score`, so the score would be 0 and every app "High Risk". `code_analysis` is
  `{findings, summary}`, so code findings would never be counted and the PDF would report none.
- Checked against MobSF `master` source only. **Not reproduced with a live MobSF.** Verify with one real
  scan before publishing screenshots or claiming these features.
- Fix: take the score from MobSF's scorecard endpoint, read `code_analysis.findings`, add a fixture test from
  a real report, and pin the MobSF image (`docker-compose.yml` uses `latest`).

### M6. Dashboard shows invented data (pre-existing)
`frontend/src/pages/Dashboard.jsx:81-86,157-195`
- "Vulnerability Severity Distribution" is hard-coded to 24 / 45 / 89, even for an account with no scans.
- Fix: derive it from real data or remove it. It should not appear in a public README screenshot as is.

### M7. README is wrong after this PR
`README.md`
- Env table says `MONGO_URI` and `REDIS_URL` are optional with defaults; they are required. `CORS_ORIGINS`
  (required) and `MAX_FILE_SIZE` are missing.
- Step 3 says a password of at least 6 characters; the minimum is 10.
- "Node.js 18 or later" is wrong: mongoose 9 needs 20.19+, vitest 5 needs 22.12+; `.nvmrc` is 22.24.0.
- "Planned" says only config and token signing are tested and there is no CI.
- Missing: the auth limit (10 per 15 min), 1 h sessions.
- "License" is still a placeholder although `LICENSE` exists.
- `docs/PROJECT_CONTEXT.md` still has template text in "Stack" and "Important decisions".

## Minor

| # | Where | Problem and fix | Reproduced |
|---|---|---|---|
| m1 | `queues/scanQueue.js:11`, `scanController.js:36` | With Redis down the upload request never returns, the file stays and the scan stays `pending`. Fail fast on the producer connection and mark the scan failed. | yes (8 s client timeout) |
| m2 | `queues/scanQueue.js:53-58`, `scanController.js` status routes | Raw `errorMessage` (internal host and port, or MobSF text) is stored and returned, bypassing the error handler. Return a generic message. | yes |
| m3 | `services/mobsfService.js:60,71` | No timeout on MobSF calls; two hung scans stall the worker (concurrency 2). Use a large finite timeout. | no |
| m4 | `scanController.js:66,100` | Another user's scan returns 401 (and reveals it exists). Return 404; the frontend will need 401 to mean "session expired". | yes |
| m5 | `queues/scanQueue.js:38` | PDF name comes from the file hash, so two users scanning the same APK write the same file. Name it by scan id. | no |
| m6 | `backend/Dockerfile` | Runs as root; no `NODE_ENV`; build tools stay in the image. Add `USER node` and create writable `uploads/` and `logs/`. | no (image not built) |
| m7 | `docker-compose.yml` | MongoDB, Redis (no auth) and MobSF are published on all interfaces. Bind to `127.0.0.1:`. | no |
| m8 | `.github/workflows/ci.yml` | Besides B1: no secret scan, `audit` gate is `critical` only, the backend has no lint. A lint with `no-redeclare`/parse checks would catch B1. | n/a |
| m9 | `Dashboard.jsx:117` | Average score: `a / n \|\| 1` shows `1/100` when no scan has a score, and zero scores are excluded. | by reading |
| m10 | `Dashboard.jsx:214-220` | Score 0 shows "-"; a score of 50 is red while the API calls it medium. No `uploading` status badge, so the status cell is blank during the main phase of a scan. | by reading |
| m11 | `tests/errors.test.js`, `tests/auth.test.js` | No HTTP-level upload test and no cross-user ownership test (the two main behaviours here). `jwt-test.js` stubs the database. No worker or PDF test. | n/a |

## Nits
- `scanController.js:104-106`: dynamic imports of static modules.
- `pdfService.js`: debug `console.log` lines.
- "Invalid APK format detected globally. Aborting." is odd user-facing text.
- `CORS_ORIGINS` entries with a trailing slash silently never match.

## Checked and fine
- Ownership is enforced on status, list and download (cross-user requests refused, reproduced).
- JWT: HS256 pinned, 1 h expiry, deleted user rejected, secret at least 32 characters, no fallback.
- zod rejects operator objects on register and login; invalid ids return 400; oversize upload returns 413 and
  leaves no file; wrong field returns 400; bad magic bytes are rejected and removed.
- With B1 patched, upload to completed scan to PDF download works on the upgraded packages (stub MobSF).
- Intended breaking changes: `MONGO_URI`, `REDIS_URL`, `CORS_ORIGINS` now required; secrets of 32+
  characters; passwords of 10+ for new accounts (existing users can still sign in).
- `.gitleaksignore`: both entries are for fixed `test-` fixture values in `backend/vitest.config.js`, now
  generated at runtime. Justified. `7f3bd2c` is on no local branch, so that line may be removable.

## Dependencies
- `react-router-dom` (1 high, 1 moderate): **not reachable in practice.** The app uses `BrowserRouter` with
  declarative routes; no SSR or hydration, no `redirect()` or loaders, and every `navigate`/`Link` target is a
  constant. Only the matcher ReDoS touches used code, on the visitor's own URL. Upgrade later, not a gate.
- Backend: 6 moderate (`qs`, `uuid` via `bullmq` 4, `minimatch` via `nodemon`, `cron-parser` chain); most
  fix with `npm audit fix`, `uuid` needs `bullmq` 6.

## Screens available for README screenshots
1. `/login`: sign-in card (ready).
2. `/dashboard`: KPI cards, two chart panels, scan table (empty or with scans). Not until M5 and M6 are fixed.
3. `/scan`: drop zone; file selected; uploading with progress (ready once a file is chosen).
4. Generated PDF summary (not a UI screen; content depends on M5).

## UI problems (by reading the code, not viewed in a browser)
- "Export Report" button does nothing; KPI cards look clickable but are not; OWASP panel is a placeholder.
- `/scan` has no auth guard; signed-out `/dashboard` has no link to log in; no sign-up page.
- Upload errors render only inside the file preview, so a rejected file type shows **no message** when no
  file is selected yet (`Upload.jsx:141-176`).
- Choosing the same file again after removing it may not fire `onChange` (input value is not reset).
- Logout and remove-file buttons have no accessible name; the drop zone is not keyboard operable; labels are
  not tied to inputs.

## Not verified
Docker image build, `docker compose up`, a live MobSF, a browser session, GitHub Actions itself (including
the pinned action SHAs), and `quality.sh`.
