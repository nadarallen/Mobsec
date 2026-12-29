# Mobsec

> **Where the code is:** this page describes the newest version, on the [`t3/mobsec-m4`](https://github.com/nadarallen/Mobsec/tree/t3/mobsec-m4) branch. The `main` branch still has an earlier version, so check out that branch to run what you see here.

A web dashboard for scanning Android APKs with [MobSF](https://github.com/MobSF/Mobile-Security-Framework-MobSF).
You upload an APK, a background worker sends it to MobSF, and the dashboard shows the security score,
a count of high-severity findings and exposed secrets, plus a downloadable PDF summary.

**Status: working prototype, run locally.** It is not deployed, and some parts are still planned (see below).

## Screenshots

![Mobsec dashboard with totals, findings by severity, OWASP Mobile Top 10 and the scan history](docs/images/dashboard.png)

| Sign in | First visit | New scan |
|---|---|---|
| ![Sign-in page](docs/images/sign-in.png) | ![Dashboard before the first scan, with the three steps](docs/images/dashboard-empty.png) | ![New scan page with the upload area](docs/images/new-scan.png) |

| Tablet | Phone | PDF report |
|---|---|---|
| ![Dashboard on a tablet](docs/images/dashboard-tablet.png) | ![Dashboard on a phone](docs/images/dashboard-mobile.png) | ![First page of the PDF report](docs/images/pdf-report.png) |

*The app pictures use made-up sample scans. The PDF page comes from a real MobSF v4.7.1 scan of
InsecureBankv2, a public training app that is vulnerable on purpose; the signer's name is covered.*

## What works now

- **Login** with JWT (bcrypt-hashed passwords, 1-hour sessions). There is no sign-up page yet, so you create a test user with the seed script.
- **Token storage:** the JWT is kept in `localStorage`, so any script injected into the page (for example through an XSS vulnerability) can read it. Moving tokens to `httpOnly` cookies is a later decision.
- **APK upload** with three checks: `.apk` extension, MIME type, and the ZIP magic bytes (`PK\x03\x04`), so a renamed file is rejected.
- **Background scanning** with BullMQ on Redis. The upload returns `202` at once, and the dashboard polls for the result, so a slow MobSF scan never times out the request.
- **Scan results** saved in MongoDB per user: MobSF security score, severity chart and OWASP Mobile Top 10 chart from MobSF's own findings, high-severity manifest and code findings, and secrets count. Users can only see their own scans.
- **Risk label** (`Low Risk` at 80+, `Medium Risk` at 50–79, `High Risk` below 50, or `Not rated` if MobSF did not return a score) from `backend/services/mobsfService.js`.
- **Clear states:** the dashboard shows a first-scan guide, loading placeholders, and an error with a way to go on. A failed scan says why and offers "Try again", which opens the upload page. An expired session signs you out with a message.
- **Works on phones, tablets and desktops**, with keyboard focus, labelled controls and reduced motion supported.
- **PDF summary** generated with PDFKit, downloadable from the dashboard: lists high-severity findings, dangerous permissions, a count of possible secrets (never their values), and a checklist of what MobSF reported.
- **Hardening:** Helmet headers, rate limits per IP (100 requests per 15 minutes on `/api`, 600 per 15 minutes on `GET /api/scans`, 10 per 15 minutes on `/api/auth`), central error handling, and Winston logs.

## How it works

MobSF is a strong scanner for Android apps, but one scan can take minutes and its report is long. Mobsec puts a queue in front of it and a short, readable dashboard behind it.

```mermaid
flowchart LR
    User["Browser<br/>(React)"] -->|"upload APK"| API["Express API"]
    API -->|"scan: pending"| DB[("MongoDB")]
    API -->|"job"| Queue["BullMQ queue<br/>(Redis)"]
    Queue --> Worker["Worker"]
    Worker -->|"upload, scan, report"| MobSF["MobSF"]
    Worker -->|"score and findings"| DB
    Worker --> PDF["PDF report"]
    User -->|"asks for progress"| API
```

1. **Sign in.** The API checks the password and returns a token that is valid for one hour.
2. **Upload.** The API checks that the file really is an APK, saves a scan with the status `pending`, puts a job in the queue and answers at once with `202`.
3. **Scan.** The worker takes the job (two at a time), sends the APK to MobSF, starts the scan and fetches the JSON report. The status changes to `uploading`, then `scanning`.
4. **Shorten.** The worker keeps what matters: the score, how many findings of each severity, the OWASP Mobile Top 10 groups and how many secrets were found.
5. **Report.** It writes the PDF, which also lists dangerous permissions, saves the results and sets the status to `completed`. If a step fails, the job is tried up to 3 times, or fails at once when trying again can't help. Then the scan becomes `failed`, with a reason the user can read.
6. **Show.** The dashboard asks for progress until the scan is done, then draws the charts. Every query is limited to the signed-in user.

| Part | Tech | Code |
|---|---|---|
| Frontend | React 18, Vite, Tailwind CSS, Recharts | `frontend/src` |
| API | Node.js, Express | `backend/server.js`, `backend/routes`, `backend/controllers` |
| Queue and worker | BullMQ, ioredis | `backend/queues/scanQueue.js`, `backend/worker.js` |
| MobSF client | axios | `backend/services/mobsfService.js` |
| PDF | PDFKit | `backend/services/pdfService.js` |
| Data | MongoDB, Mongoose | `backend/models` |

## Run it locally

You need Docker and Node.js 22.24 (see `.nvmrc`).

1. Create `backend/.env` from the template:
   ```bash
   cp backend/.env.example backend/.env
   ```
   Set `MOBSF_API_KEY` and `JWT_SECRET` (32+ characters), each to its own value from `openssl rand -hex 32`.
   There are no built-in fallbacks: the API refuses to start while either is empty or still holds
   one of the old public placeholder values.
2. Start MongoDB, Redis and MobSF (pinned to `v4.7.1`, ports bound to `127.0.0.1`), passing the same file so MobSF gets the same API key:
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

## Tests and checks

| Check | Command | Covers |
|---|---|---|
| Backend tests | `cd backend && npm test` | 20 `node:test` and 114 `vitest` tests. No MongoDB, Redis or MobSF needed. |
| Frontend lint | `cd frontend && npm run lint` | ESLint, no warnings allowed |
| Frontend build | `cd frontend && npm run build` | Production build in `frontend/dist` |

The frontend has no automated tests yet.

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

## Security notes

- Never commit `.env`. No credentials are built into the code; set your own.
- Earlier commits contain placeholder fallback values for the MobSF key and JWT secret. Treat both as public and never reuse them.
- Uploaded APKs are deleted after each scan, whether it succeeds or fails.

## License

[MIT](LICENSE)
