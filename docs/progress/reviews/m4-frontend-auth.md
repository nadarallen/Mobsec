# M4 Independent Review — Frontend Auth & Dependency Refresh

Verdict: PASS

## Findings

No blocker, major, or minor findings.

## Verified in Code

- **Single token owner (`frontend/src/context/AuthContext.jsx`, `frontend/src/api.js`):** Only `AuthContext` reads/writes `localStorage` (`mobsf_user`, `mobsf_manual_logout`) and `sessionStorage` (`mobsf_session_expired`). `api.js` keeps only an in-memory `authToken` synced via `useLayoutEffect`.
- **401 handling & in-flight/late responses (`frontend/src/api.js:35-43`, `frontend/src/context/AuthContext.jsx:88-107`):** Request interceptor stamps `config.__authToken`; response interceptor ignores `/auth/login` and only invokes `unauthorizedHandler` when `failedToken === authToken`. `handleUnauthorized` also checks `readStoredUser(false)` so a stale 401 never clobbers a newer session.
- **Downloads & uploads (`frontend/src/pages/Dashboard.jsx:117-146`, `frontend/src/pages/Upload.jsx:70-97`):** Both use `api`, so 401 responses route through the global interceptor.
- **Manual sign-out & multi-tab sync (`frontend/src/context/AuthContext.jsx:113-128`, `frontend/src/context/AuthContext.jsx:163-174`):** `logout()` writes `mobsf_manual_logout` before removing `mobsf_user`, suppressing `sessionExpired` and `state.from` in both the current tab and other tabs. `event.key === null` (`localStorage.clear()`) safely signs out.
- **StrictMode & polling cleanup (`frontend/src/main.jsx`, `frontend/src/pages/Login.jsx:20-31`, `frontend/src/pages/Dashboard.jsx:91-104`):** `Login.jsx` consumes `sessionExpired` once while keeping `error` across StrictMode remounts. `Dashboard.jsx` clears `timeoutIdRef` and guards on `mountedRef.current` on unmount.
- **Safe return path & accessibility (`frontend/src/utils/getSafeReturnPath.js`, `frontend/src/pages/Login.jsx:57-61`):** `getSafeReturnPath` rejects protocol-relative paths, backslashes, and cross-origin URLs, falling back to `/dashboard`. The session-expired/error banner uses `role="alert"`.
- **README (`README.md:22`):** Documents that JWTs in `localStorage` are readable by XSS and that moving to `httpOnly` cookies is a later decision.

## Unverified

- `npm audit --omit=dev`, `npm run lint`, `npm run build`, backend test suite, and live browser execution (npm and browser are unavailable in this sandbox).
