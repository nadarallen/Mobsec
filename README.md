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

1. Start MongoDB, Redis and MobSF:
   ```bash
   docker compose up -d
   ```
2. Create `backend/.env`:
   ```bash
   PORT=3001
   MONGO_URI=mongodb://127.0.0.1:27017/mobsfDB
   MOBSF_URL=http://127.0.0.1:8000
   MOBSF_API_KEY=<the API key shown on MobSF's API docs page at http://localhost:8000/api_docs>
   JWT_SECRET=<any long random string>
   ```
3. Start the API and create a test user:
   ```bash
   cd backend
   npm install
   node seed.js
   npm run dev
   ```
4. Start the frontend in a second terminal:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
5. Open http://localhost:5173 and sign in with the test user from `seed.js`.

The Vite dev server forwards `/api` to the API on port 3001.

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
- Tests and CI
- iOS (IPA) support and a CLI or GitHub Action to scan from CI

## Security notes

- Never commit `.env`. The values in `seed.js` are for local testing only.
- Uploaded APKs are deleted after each scan, whether it succeeds or fails.

## License

<Add a LICENSE file, for example MIT, and name it here.>
