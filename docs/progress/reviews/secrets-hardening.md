# Review: secrets hardening (`origin/main..main`, 25535ff..0beedac)

Reviewer: qa-reviewer, 2026-12-22. HEAD 0beedac, tree clean before this file was added.

**SUMMARY: approve with fixes.** The fail-closed change, the seed/debug script changes and the port
alignment work. One built-in secret fallback remains (M1 below), so "no built-in secrets" is not yet true.
Fix it before pushing. M2 is a pre-existing unauthenticated crash that should be fixed next.

## Checks run
| Check | Result |
|---|---|
| `cd backend && npm test` | 10/10 pass, 0 skipped |
| `cd frontend && npm run build` | pass (582 kB chunk warning) |
| `gitleaks git --redact --log-opts=origin/main..main .` | 6 commits, no leaks |
| `gitleaks dir --redact .` | no leaks |
| `gitleaks git --redact --log-opts=--all .` | 1 hit: `backend/vitest.config.js:11`, commit 7f3bd2c (t3/mobsec-M1, not in this range; value not inspected) |
| `git log -p origin/main..main` grep (home paths, emails, key material) | no home paths or keys; only noreply, example.com and the placeholder seed email |
| `server.js`, `dump.js`, `dump_mobsf.js`, `fetch_363.js` with empty env | all exit 1 naming both variables |
| `quality.sh .` (root) | FAIL: secrets (the hit above), sast (3), deps; format/lint/types/test/build SKIP at root |
| `quality.sh --skip secrets,sast,deps backend` | test PASS; other stages SKIP |
| `quality.sh --skip secrets,sast,deps frontend` | build PASS; lint FAIL (exit 127, known: ESLint not installed) |
| Vite proxy target, scratch copy | default 3001; `backend/.env` PORT and shell PORT honoured |

Pre-existing scan results, not changed by this range (lockfiles untouched): trivy reports backend
38 HIGH + 3 CRITICAL, frontend 15 HIGH, and a root-user Dockerfile. Semgrep reports missing `USER`,
`scanQueue.js:32` path resolve and `fileHelpers.js:28` format string (not triaged further).

Not verified: a running stack (MongoDB, Redis, MobSF), `docker compose up`, the Docker image build.

## Developer claims
Confirmed: both secrets required, variable named, no values printed; `REDIS_URL` added; seed needs
`SEED_EMAIL`/`SEED_PASSWORD` and refuses production; debug scripts read config; Vite proxy and port
default; `EXPOSE 3001`; tests 10/10; compose `:?` for the live `mobsf` service; no `VITE_` or
`import.meta.env` use in the frontend; JWT sign and verify both use `config.JWT_SECRET`.

**Not confirmed:** "no remaining built-in secrets in the working tree" (M1).

## Findings

### Major

**M1. JWT secret fallback still in `docker-compose.yml:12`** (in scope; 0beedac edited line 11 only)
- The commented `backend` service has `JWT_SECRET=${JWT_SECRET:-<public placeholder>}`.
- Scenario: someone uncomments the block without setting `JWT_SECRET`. Compose supplies the value that
  is public in git history, `env.js` accepts it, and anyone can forge a login token for any user id.
- Latent today because the block is commented out.
- The same block still uses port 3000 (`:5`, `:7`), so uncommenting it also brings back the port mismatch.
- Fix: `${JWT_SECRET:?set JWT_SECRET}`, port 3001.
- Failing test (`backend/tests/compose-test.js`):
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('compose has no default for any secret, even in comments', () => {
    const yml = readFileSync(new URL('../../docker-compose.yml', import.meta.url), 'utf8');
    assert.doesNotMatch(yml, /\$\{(JWT_SECRET|MOBSF_API_KEY):?-/);
});
```

**M2. `Authorization: Bearer` with no token crashes the API** (pre-existing, `backend/middlewares/authMiddleware.js:8-28`)
- `jwt.verify(undefined)` throws, the catch sends 401, then `if (!token)` at :26 sends again. The second
  send throws `ERR_HTTP_HEADERS_SENT` inside an async middleware. Express 4.22 does not catch it and
  `server.js` has no `unhandledRejection` handler, so Node ends the process.
- Scenario: one unauthenticated request to any `/api/scans` route takes down the API and its scan worker.
- Evidence: the real `protect` mounted on Express in a scratch script raised
  `UNHANDLED REJECTION: ERR_HTTP_HEADERS_SENT`.
- Fix: `return` after each response (or check `!token` before `try`).
- Failing test (add to `backend/tests/jwt-test.js`):
```js
test('a Bearer header without a token gets exactly one 401', async (t) => {
    t.mock.method(console, 'error', () => {});
    let sends = 0;
    const res = response();
    res.json = function (body) { sends += 1; this.body = body; return this; };
    await protect({ headers: { authorization: 'Bearer' } }, res, assert.fail);
    assert.deepEqual([res.statusCode, sends], [401, 1]);
});
```

### Minor

**m1. Public placeholder values are still accepted** (`backend/config/env.js:6`)
- An existing `.env` or shell that still holds the old placeholders starts normally, so tokens stay forgeable.
  A one-character `JWT_SECRET` is also accepted.
- Failing test (run in a scratch directory: fails today), for `backend/tests/config-test.js`:
```js
test('refuses the placeholder values that are public in git history', () => {
    const r = loadConfig({ MOBSF_API_KEY: 'your-secret-api-key', JWT_SECRET: 'super-secret-jwt-key' });
    assert.notEqual(r.status, 0);
});
```
- M1 branch's zod config requires 32 characters, which covers this secret's placeholder but not the MobSF one.

**m2. `seed.js:42` can print the typed password in clear text** (newly relevant: the password is now user-supplied)
- A password under 6 characters fails validation and `console.error(..., error)` prints the Mongoose error,
  which includes the rejected value. This defeats the README's `read -rs`.
- Evidence: `util.inspect(new User({... password: <dummy>}).validateSync())` contains the dummy value.
- Fix: print `error.message` only. Failing test (static; a behavioural one needs a database):
```js
test('seed.js does not log the whole error object', () => {
    const src = readFileSync(new URL('../seed.js', import.meta.url), 'utf8');
    assert.doesNotMatch(src, /console\.error\([^)]*,\s*error\s*\)/);
});
```

**m3. README step 3 breaks in zsh** (`README.md:56-57`)
- Interactive zsh does not treat `#` as a comment by default. The apostrophe in "user's" opens a quote.
- Evidence: line 56 fed to `zsh -f -i` gives `quote>` prompts and `unmatched '`.
- Fix: move the comments out of the code block. Check: the same pipe prints `got=a@example.com`.

**m4. `seed.js:23` ignores `MONGO_URI`** (pre-existing; now documented as configurable in `README.md`)
- With a non-default `MONGO_URI` the user is seeded into another database and login returns 401.
  `clear_db.js:7` and `test_pdf.js:7` also bypass `config`, contrary to `docs/PROJECT_CONTEXT.md:21`.
- Failing test (static): `assert.doesNotMatch(seedSource, /mongoose\.connect\('mongodb:/)`.

**m5. Every compose command now needs the key** (`docker-compose.yml:45`)
- `docker compose ps` and `docker compose config -q mongo` without `MOBSF_API_KEY` fail on interpolation
  (run; `down`/`logs` are expected to behave the same, not run). The README shows `--env-file` for `up` only.
- Fix: add one README line saying to pass `--env-file backend/.env` to every compose command. No test.

**m6. Stale state docs** (`docs/progress/TASKS.md:10`, `:19`; `docs/PROJECT_CONTEXT.md:35`)
- They still say the MobSF compose fallback is open (T-005 `todo`), but 0beedac removed it. The real
  remaining item is the JWT one (M1).

**m7. Root commands do not work** (`t3.json:7`, `:14`; `AGENTS.md:15-16`)
- There is no root `package.json`: `npm test` fails with ENOENT and the worktree setup silently does nothing.
- Check: `npm test` at the repo root exits 0.

**m8. No `backend/.dockerignore`** (pre-existing; planned in M3)
- `COPY . .` (`backend/Dockerfile:15`) would bake `backend/.env`, with both secrets, into a manually built image.

### Nit
- `frontend/vite.config.js:10`: `loadEnv` also reads `.env.development`/`.env.local`, the API reads only
  `.env`; a `PORT` there makes them diverge (reproduced with `.env.development`).
- `backend/config/env.js:19-20`: the MobSF key is trimmed, the JWT secret is not.
- `backend/.env` is read from the working directory, so `node backend/server.js` from the root now fails
  (safely) even though the file exists.

## Follow-ups outside this range
- Delete any database user created by the old seed (placeholder email and password).
- Already planned in `docs/plans/IMPLEMENTATION_PLAN.md`: operator injection and open registration
  limits (F3, F5), dependency upgrades (M2, M4), non-root images (M3).
- Fix the gitleaks hit in t3/mobsec-M1 before merging that branch.
