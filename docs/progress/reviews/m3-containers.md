# M3 Security Review — Containers and Compose

Verdict: PASS

## Findings

### Minor
1. **`docker-compose.yml:108-115` — MongoDB healthcheck passes password on CLI**
   - Scenario: `mongosh ... --password "$$MONGO_INITDB_ROOT_PASSWORD"` exposes the root password in the container's process list (`ps`) during each healthcheck.
   - Smallest fix: Pass the password via `MONGOSH_PASSWORD` or `mongosh --eval` reading `process.env.MONGO_INITDB_ROOT_PASSWORD` (as `redis` does with `REDISCLI_AUTH`).

2. **`docker-compose.yml:8-76` — Missing resource limits and `read_only` on `api`/`worker`**
   - Scenario: `api` and `worker` have writable container filesystems (outside `/usr/src/app/uploads`), and no service defines CPU/memory limits (`mem_limit` / `deploy.resources.limits`), allowing a runaway scan or OOM to impact the host.
   - Smallest fix: Add `mem_limit` (and `read_only: true` with `tmpfs: [/tmp]` and a `logs` volume if needed) to `api` and `worker`.

3. **`docker-compose.yml:100-143` — `mongo`, `redis`, `mobsf` lack `cap_drop: ALL` and `no-new-privileges`**
   - Scenario: Unlike `api`, `worker`, and `frontend`, the data/scanner services retain default Linux capabilities.
   - Smallest fix: Add `security_opt: [no-new-privileges:true]` and `cap_drop: [ALL]` (plus minimal required caps if needed by entrypoint) to `mongo`, `redis`, and `mobsf`.

## What Could Not Be Verified (UNVERIFIED)
- `git diff 317ea80..HEAD`: failed because `.git` is not a valid repository in this sandbox.
- `docker compose config`, `docker compose build`, and runtime container/healthcheck/network/auth behavior: Docker is not available in this sandbox.
