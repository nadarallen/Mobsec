# Re-review: PR #3 (`593c934..0f5e799`)

Commits `5d3cb4a` and `0f5e799` on `t3/mobsec-m0-m1-on-main`, 2026-12-25.
**Verdict: approve with fixes.** The blocker and all seven majors are fixed. What is left is minor.
`quality.sh` currently fails (see "Gates"), which needs a decision.

## Checks run

- `cd backend && npm test` on Node 26.15.0 and 22.24.0: 20 node:test and 78 vitest pass, 0 failures.
- `cd frontend && npm run lint`: pass. `npm run build`: pass (one 668 kB chunk warning).
- `node server.js` (Node 22.24.0, scratch copy) with throwaway MongoDB 7 and Redis 7.4 containers and a stub
  MobSF: register, login, upload, scan, PDF download, cross-user access, upload error cases, Redis paused,
  Redis stopped, rate limits. Containers removed afterwards.
- Backend Docker image build: runs as `node`, `NODE_ENV=production`, `uploads/` and `logs/` writable.
- `appsec.py` and the Android rules read inside the MobSF `v4.7.1` image.
- The two CI action SHAs match the upstream `v7.0.1` and `v7.2.0` tags.
- `npm audit` in both packages; `quality.sh .`.
- Screenshots viewed; diff searched for home paths and private keys: none found.

## Earlier findings

| ID | State | Evidence |
|---|---|---|
| B1 server does not start | fixed | Duplicate import removed; server started and served requests; `tests/server.test.js` parses every backend file; CI has a start step |
| M1 polling and expired session | fixed | Status GETs have a 600 limit and stayed served after the 100 limit was used up; polling backs off; 401 clears the session (`frontend/src/api.js:30-42`, read, not run in a browser) |
| M2 proxy rate-limit key | fixed | `TRUST_PROXY` (0 to 10, default 0); forwarded header ignored when off (live); trusted-hop test passes. A proxied deployment must set it |
| M3 stack traces by default | fixed | Default is `production`, also in the Dockerfile; bad multipart and bad JSON return 400 (live). `.env.example` still sets `development` |
| M4 partial uploads left | fixed | multer 2, `files: 1`, `fields: 0`; aborted, slow, truncated and oversize uploads left nothing. No sweep for files orphaned by a crash |
| M5 score and code findings | fixed | Reads `appsec.security_score` and `code_analysis.findings`, image pinned; matches MobSF 4.7.1 source. Real scan accepted from the coordinator. See open question below |
| M6 invented chart data | fixed | Severity and OWASP charts are computed from stored scan counts |
| M7 README | fixed | Env table, Node version, password length, limits, sessions and license match the code |
| m1 Redis down | **partly** | Stopped Redis: 503 in 8 ms, file removed. Paused Redis, or Redis down at API start: still hangs (N1) |
| m2 raw error messages | fixed | Stored and returned message is generic (`scanQueue.js:51-56`) |
| m3 no MobSF timeout | fixed | 10, 30 and 2 minutes (`mobsfService.js`) |
| m4 401 for other users' scans | fixed | 404 on status and download (live) |
| m5 PDF name collision | fixed | `<scanId>_report.pdf` |
| m6 Dockerfile | fixed | Built and checked; build tools remain in the image |
| m7 ports on all interfaces | fixed | All three bound to `127.0.0.1` |
| m8 CI | **partly** | Start step added. Still no secret scan or backend lint; audit gate is `critical` only |
| m9 average score | fixed | Zero scores counted, `-` when none |
| m10 score and status display | fixed | 80/50 colours, score 0 shown, `uploading` badge |
| m11 test gaps | **partly** | HTTP upload, ownership and PDF tests added; still no worker test |
| Nits | **partly** | Debug logs gone. Dynamic imports (`scanController.js:138-140`), "detected globally" text and trailing-slash `CORS_ORIGINS` remain |
| Dependencies | not fixed | `react-router` 1 high (matcher ReDoS and others), backend 6 moderate |
| UI problems | fixed | Dead button gone, auth guard, sign-in link, upload errors always shown, input reset, labelled buttons and fields, keyboard drop zone. No sign-up page (documented) |

## New and remaining problems

All minor or nit. None blocks the merge.

### Minor

**N1. Upload still hangs when Redis is unresponsive** (`backend/queues/scanQueue.js:15-20`, `scanController.js:35-40`).
Reproduced: with Redis paused, and with Redis stopped before the API started, `POST /api/scans/upload` gave no
reply in 12 s. In the second case the APK stayed on disk and the scan stayed `pending` until Redis returned.
Fix: bound the `add` call with a timeout.
Proposed test (fails today): mock `scanQueue.add` to return a never-settling promise and expect 503, an empty
upload folder and a `failed` scan within a few seconds.

**N2. The PDF states absences MobSF did not report** (`backend/services/pdfService.js:118-128`, `300`, `324`, `350`, `369`).
With sections missing from the report, the checklist says `NOT CHECKED` but the body says "No dangerous
permissions were requested by this application", "No high-severity ... reported", "No possible secrets
reported" and "Embedded Trackers Detected: 0". Reproduced with the stub (no `permissions`, no `trackers`).
A complete 4.7.1 report should not trigger it. Fix: print "Not available" for a missing section.
Proposed test (fails today): `buildReportSummary({})` returns `trackersCount: null` and `dangerousTotal: null`.

**N3. Non-ASCII file names are stored garbled** (`backend/middlewares/uploadMiddleware.js:53`). Reproduced:
an accented name came back mis-decoded in the scan record, so the dashboard shows it wrongly.
Fix: `defParamCharset: 'utf8'`. Proposed test (fails today): upload an accented name, expect the same `fileName`.

**N4. Download errors lose the server message** (`frontend/src/pages/Dashboard.jsx`, `handleDownload`).
With `responseType: 'blob'`, `error.response.data.error` is undefined, so the generic text always shows. The
object URL is also never revoked. By reading.

**N5. Accessibility** (by reading): every row's button is named "Download PDF" with no file name; scan status
changes are not announced (no live region); charts have no text alternative; headings jump from `h1` to `h3`;
small `text-gray-500` text on the dark background is below or near 4.5:1 (not measured).

**N6. Dropping a file on the drop zone during an upload** is not handled because the button is disabled and has
`pointer-events-none` (`frontend/src/pages/Upload.jsx:141-145`), so the browser may open the file and abandon
the upload. By reading; not tried in a browser.

### Nit

- `GET /api/scans<anything>` without the slash (e.g. `/api/scansZZ`) matches neither limiter
  (`backend/app.js:30,42`): 130 requests, all 404, none limited. Match `/scans` exactly or `/scans/`.
- `/api/health` shares the 100-per-window limit (19 of 105 probes got 429). Pre-existing.
- PDF section A repeats high code findings that section C also lists, because `appsec.high` includes them.
- Scans stored before this change keep their old score of 0 and now display as `0/100`.
- Dev builds (`StrictMode`) can start two polling chains in `Dashboard.jsx`.
- CI service containers have no health checks; the start step relies on its 30 s loop.

## Security notes

- Secret values: the PDF prints only a count. MobSF 4.7.1 puts secret values in a `warning` (or `hotspot`)
  entry of `appsec`, and the PDF prints titles and descriptions from `high` only. A marker value did not reach
  the PDF or the logs in the stub run.
- Ownership, token checks and upload validation behaved as expected. The token stays in `localStorage`
  (pre-existing).
- Pre-existing and open: registration is public, PDFs are never deleted, and there is no per-user quota on
  queued uploads.

## Gates

`quality.sh .` fails:
- `sast` (semgrep): 2 findings, `path-join-resolve-traversal` in `scanQueue.js` and `unsafe-formatstring` in
  `utils/fileHelpers.js`. Both judged false positives: the inputs are server-generated.
- `deps` (trivy): `react-router` 6.30.6, one high (denial of service in route matching). The earlier review
  judged it low risk here.
- `secrets` (gitleaks): pass.

## Not verified

GitHub Actions itself, `docker compose up`, a live MobSF, a browser session, and behaviour of a large upload
with an expired token.

Open question: the real-scan screenshot shows no OWASP categories for InsecureBankv2, although MobSF 4.7.1
tags several warning-level Android rules (external storage, weak randomness, WebView) with a category. The
parser accepts the raw `m2` form, so this may be correct. Compare the chart with `code_analysis.findings` in
that scan's report before relying on the screenshot.
