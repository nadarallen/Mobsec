# Mobsec

Mobsec is a React and Express platform for uploading APK files and coordinating
MobSF security scans.

## Prerequisites

- Node.js 20 or later
- npm
- MongoDB
- Redis
- A running MobSF service

## Setup

1. Install and start MongoDB and Redis.
2. Install backend dependencies:

   ```sh
   cd backend
   npm ci
   npm run dev
   ```

3. In another terminal, install and start the frontend:

   ```sh
   cd frontend
   npm ci
   npm run dev
   ```

The frontend is served by Vite and the backend is started by Express.

## Required backend environment variables

Set these variables in the backend process environment or an uncommitted
`.env` file:

| Variable | Purpose |
| --- | --- |
| `JWT_SECRET` | Secret used to sign and verify authentication tokens |
| `MOBSF_API_KEY` | API key used to access the MobSF service |
| `MONGO_URI` | MongoDB connection URI |
| `REDIS_URL` | Redis connection URI |
| `CORS_ORIGINS` | Comma-separated frontend origins allowed by CORS |
| `MOBSF_URL` | Base URL of the MobSF service |

`PORT` is optional and defaults to the backend's configured application port.
`UPLOAD_DIR` is optional and controls where uploaded files are stored.

The backend must be restarted after environment changes.

## Seed data

The seed script refuses to run in production and requires credentials supplied
through the environment:

```sh
SEED_EMAIL=<seed-user-email> SEED_PASSWORD=<seed-user-password> node backend/seed.js
```

Do not use shared or production credentials for development seed data.

## Quality checks

```sh
cd frontend
npm ci
npm run lint
npm run build
```
