# Mobsec

A web dashboard for scanning Android APKs with [MobSF](https://github.com/MobSF/Mobile-Security-Framework-MobSF).
You upload an APK, a background worker sends it to MobSF, and the dashboard shows the security score,
a count of high-severity findings and exposed secrets, plus a downloadable PDF summary.

**Status: working prototype, run locally.** It is not deployed, and some parts are still planned (see below).

## Screenshots

![Mobsec dashboard showing a scan summary, severity chart, and OWASP Mobile Top 10 chart](docs/images/dashboard.png)

| New scan | Mobile dashboard | PDF report |
|---|---|---|
| ![New scan upload form](docs/images/new-scan.png) | ![Mobsec dashboard on mobile](docs/images/dashboard-mobile.png) | ![Downloaded PDF summary report](docs/images/pdf-report.png) |

*Shown: a real MobSF v4.7.1 scan of InsecureBankv2, a public training app that is vulnerable on purpose.*

## What works now

- **Login** with JWT (bcrypt-hashed passwords, 1-hour sessions). There is no sign-up page yet, so you create a test user with the seed script.
- **APK upload** with three checks: `.apk` extension, MIME type, and the ZIP magic bytes (`PK\x03\x04`), so a renamed file is rejected.
- **Background scanning** with BullMQ on Redis. The upload returns `202` at once, and the dashboard polls for the result, so a slow MobSF scan never times out the request.
- **Scan results** saved in MongoDB per user: MobSF security score, severity chart and OWASP Mobile Top 10 chart from MobSF's own findings, high-severity manifest and code findings, and secrets count. Users can only see their own scans.
- **Risk label** (`Low Risk` at 80+, `Medium Risk` at 50–79, `High Risk` below 50, or `Not rated` if MobSF did not return a score) from `backend/services/mobsfService.js`.
- **PDF summary** generated with PDFKit, downloadable from the dashboard: lists high-severity findings, dangerous permissions, a count of possible secrets (never their values), and a checklist of what MobSF reported.
- **Hardening:** Helmet headers, rate limits per IP (100 requests per 15 minutes on `/api`, 600 per 15 minutes on `GET /api/scans`, 10 per 15 minutes on `/api/auth`), central error handling, and Winston logs.

## How it works

```
React (Vite) ──/api──> Express API ──> MongoDB (users, scans)
                           │
                           └─> BullMQ queue (Redis) ──> worker ──> MobSF REST API
                                                            └──> PDF report on disk
```

| Part | Tech | Code |
|---|---|---|
| Frontend | React 18, Vite, Tailwind CSS, Recharts | `frontend/src` |
| API | Node.js, Express | `backend/server.js`, `backend/routes`, `backend/controllers` |
| Queue and worker | BullMQ, ioredis | `backend/queues/scanQueue.js`, `backend/worker.js` |
| MobSF client | axios | `backend/services/mobsfService.js` |
| PDF | PDFKit | `backend/services/pdfService.js` |
| Data | MongoDB, Mongoose | `backend/models` |

## Run it in containers

You need Docker and Docker Compose. The local setup serves plain HTTP on `127.0.0.1` only.

1. Create `.env` from the root template:
   ```bash
   cp .env.example .env
   ```
   Fill in `MOBSF_API_KEY`, `JWT_SECRET`, `MONGO_INITDB_ROOT_PASSWORD`, and `REDIS_PASSWORD` using `openssl rand -hex 32` for each. Compose refuses to start if any secret is missing.
2. Build and start all services (`api`, `worker`, `frontend`, `mongo`, `redis`, `mobsf`):
   ```bash
   docker compose up -d --build
   ```
   Only `frontend` publishes a port (`127.0.0.1:8080` by default, configurable via `FRONTEND_PORT`).
   Note: `mongo:7.0` uses a new named volume (`mongo-data-v7`) with authentication enabled. Any old local data from `mongo:6` remains in the old `mongo-data` volume.
3. Create a test user in the running stack (`seed.js` refuses to run with `NODE_ENV=production`). The first line waits twice: type the email and press Enter, then type a password of at least 10 characters (not echoed) and press Enter:
   ```bash
   read -r SEED_EMAIL && read -rs SEED_PASSWORD && export SEED_EMAIL SEED_PASSWORD
   docker compose exec -e NODE_ENV=development -e SEED_EMAIL -e SEED_PASSWORD api node seed.js
   unset SEED_EMAIL SEED_PASSWORD
   ```

## Run it locally for development

You need Docker and Node.js 22.24 (see `.nvmrc`).

1. Create `.env` at the repo root (for Compose) and `backend/.env` from `backend/.env.example`:
   ```bash
   cp .env.example .env
   cp backend/.env.example backend/.env
   ```
   Set `MOBSF_API_KEY`, `JWT_SECRET`, `MONGO_INITDB_ROOT_PASSWORD`, and `REDIS_PASSWORD` in `.env`, and match `MOBSF_API_KEY`, `JWT_SECRET`, `MONGO_URI` (with `authSource=admin`), and `REDIS_URL` in `backend/.env`.
2. Start only MongoDB, Redis, and MobSF with host ports bound to `127.0.0.1`:
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d mongo redis mobsf
   ```
3. Create a test user and start the API (`seed.js` needs `SEED_EMAIL` and `SEED_PASSWORD`,
   and refuses to run with `NODE_ENV=production`):
   ```bash
   cd backend
   npm install
   ```
   The next command waits twice: type the test user's email and press Enter, then type a password
   of at least 10 characters (not echoed) and press Enter.
   ```bash
   read -r SEED_EMAIL && read -rs SEED_PASSWORD && export SEED_EMAIL SEED_PASSWORD && node seed.js
   ```
   Then start the API:
   ```bash
   npm run dev
   ```
4. Start the scan worker in another terminal (the backend requires both the API and worker processes):
   ```bash
   cd backend
   npm run dev:worker
   ```
5. Start the frontend in a third terminal:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
6. Open http://localhost:5173 and sign in with the test user you created.

The Vite dev server forwards `/api` to the API. Both use `PORT` (from the shell or `backend/.env`),
default 3001.

### Environment variables (`backend/.env`)

| Variable | Required | Default |
|---|---|---|
| `MOBSF_API_KEY` | yes | none |
| `JWT_SECRET` | yes | none (32+ characters) |
| `MONGO_URI` | yes | none |
| `REDIS_URL` | yes | none |
| `CORS_ORIGINS` | yes | none (comma-separated, `*` refused) |
| `PORT` | no | `3001` |
| `MOBSF_URL` | no | `http://localhost:8000` |
| `UPLOAD_DIR` | no | `uploads/` |
| `MAX_FILE_SIZE` | no | `157286400` (150 MB) |
| `TRUST_PROXY` | no | `0` (number of proxy hops) |
| `NODE_ENV` | no | `production` (template sets `development`) |

Run the backend tests (`node:test` plus `vitest`) with `cd backend && npm test` (no MongoDB, Redis or MobSF needed).

## API

| Method | Path | What it does |
|---|---|---|
| POST | `/api/auth/register` | Create a user |
| POST | `/api/auth/login` | Get a JWT |
| POST | `/api/scans/upload` | Upload an APK (`file` field) and queue a scan |
| GET | `/api/scans` | List your scans |
| GET | `/api/scans/:id` | One scan's status and results |
| GET | `/api/scans/:id/download` | Download its PDF summary |
| GET | `/api/health` | Health check |

All `/api/scans` routes need `Authorization: Bearer <token>`.

## Planned

- Sign-up page and a deployed demo
- Object storage (S3 or MinIO) for APKs and reports, instead of local disk
- Wider test coverage, especially the frontend, which has no tests yet
- iOS (IPA) support and a CLI or GitHub Action to scan from CI

## Known limits

- Registration is an open API endpoint (`POST /api/auth/register`) with no sign-up page.
- The score and findings come from MobSF static analysis only.
- APKs and PDFs are stored on local disk.
- `react-router-dom` has an open advisory judged not reachable here; an upgrade is planned.

## Security notes

- Never commit `.env`. No credentials are built into the code; set your own.
- Earlier commits contain placeholder fallback values for the MobSF key and JWT secret. Treat both as public and never reuse them.
- Uploaded APKs are deleted after each scan, whether it succeeds or fails.

## License

[MIT](LICENSE)
