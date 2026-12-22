# Mobsec

A web dashboard for scanning Android APKs with [MobSF](https://github.com/MobSF/Mobile-Security-Framework-MobSF).
You upload an APK, a background worker sends it to MobSF, and the dashboard shows the security score,
a count of high-severity findings and exposed secrets, plus a downloadable PDF summary.

**Status: working prototype, run locally.** It is not deployed, and some parts are still planned (see below).

## What works now

- **Login** with JWT (bcrypt-hashed passwords). There is no sign-up page yet, so you create a test user with the seed script.
- **APK upload** with three checks: `.apk` extension, MIME type, and the ZIP magic bytes (`PK\x03\x04`), so a renamed file is rejected.
- **Background scanning** with BullMQ on Redis. The upload returns `202` at once, and the dashboard polls for the result, so a slow MobSF scan never times out the request.
- **Scan results** saved in MongoDB per user: MobSF security score, high-severity manifest and code findings, and secrets count. Users can only see their own scans.
- **Risk label** (Low, Medium or High) from the MobSF security score, using fixed cut-offs of 80 and 50.
- **PDF summary** generated with PDFKit, downloadable from the dashboard.
- **Hardening:** Helmet headers, a rate limit of 100 requests per 15 minutes per IP on `/api`, central error handling, and Winston logs.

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
| Queue and worker | BullMQ, ioredis | `backend/queues/scanQueue.js` |
| MobSF client | axios | `backend/services/mobsfService.js` |
| PDF | PDFKit | `backend/services/pdfService.js` |
| Data | MongoDB, Mongoose | `backend/models` |

## Run it locally

You need Docker and Node.js 18 or later.

1. Create `backend/.env` from the template:
   ```bash
   cp backend/.env.example backend/.env
   ```
   Set `MOBSF_API_KEY` and `JWT_SECRET`, each to its own value from `openssl rand -hex 32`.
   There are no built-in fallbacks: the API refuses to start while either is empty or still holds
   one of the old public placeholder values.
2. Start MongoDB, Redis and MobSF, passing the same file so MobSF gets the same API key:
   ```bash
   docker compose --env-file backend/.env up -d
   ```
   Compose needs the key for every command, so pass `--env-file backend/.env` to the others too
   (or export `MOBSF_API_KEY`):
   ```bash
   docker compose --env-file backend/.env config
   docker compose --env-file backend/.env ps
   ```
3. Create a test user and start the API (`seed.js` needs `SEED_EMAIL` and `SEED_PASSWORD`,
   and refuses to run with `NODE_ENV=production`):
   ```bash
   cd backend
   npm install
   ```
   The next command waits twice: type the test user's email and press Enter, then type a password
   of at least 6 characters (not echoed) and press Enter.
   ```bash
   read -r SEED_EMAIL && read -rs SEED_PASSWORD && export SEED_EMAIL SEED_PASSWORD && node seed.js
   ```
   Then start the API:
   ```bash
   npm run dev
   ```
4. Start the frontend in a second terminal:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
5. Open http://localhost:5173 and sign in with the test user you created.

The Vite dev server forwards `/api` to the API. Both use `PORT` (from the shell or `backend/.env`),
default 3001.

### Environment variables (`backend/.env`)

| Variable | Required | Default |
|---|---|---|
| `MOBSF_API_KEY` | yes | none |
| `JWT_SECRET` | yes | none |
| `PORT` | no | `3001` |
| `MONGO_URI` | no | `mongodb://127.0.0.1:27017/mobsfDB` |
| `REDIS_URL` | no | `redis://127.0.0.1:6379` |
| `MOBSF_URL` | no | `http://localhost:8000` |
| `UPLOAD_DIR` | no | `uploads/` |

Run the backend tests with `cd backend && npm test` (no MongoDB, Redis or MobSF needed).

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

- OWASP Mobile Top 10 mapping on the dashboard (the panel exists, the mapping does not yet)
- Sign-up page and a deployed demo
- Object storage (S3 or MinIO) for APKs and reports, instead of local disk
- Wider test coverage (only config and token signing are tested so far) and CI
- iOS (IPA) support and a CLI or GitHub Action to scan from CI

## Security notes

- Never commit `.env`. No credentials are built into the code; set your own.
- Earlier commits contain placeholder fallback values for the MobSF key and JWT secret. Treat both as public and never reuse them.
- Uploaded APKs are deleted after each scan, whether it succeeds or fails.

## License

<Add a LICENSE file, for example MIT, and name it here.>
