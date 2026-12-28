# M2 Upload and Scan Pipeline — Security & Correctness Review

Verdict: PASS WITH FIXES

## Findings

### Minor

1. **Off-by-one `attemptsMade` check in `backend/services/scanProcessor.js:104-105`**
   - **Scenario:** In BullMQ v4, `job.attemptsMade` is 0-indexed during job execution (0 on first try, 1 on second, 2 on third) and is incremented only after the processor throws. With `attempts: 3`, `isLastAttempt` (`(job.attemptsMade ?? 0) >= maxAttempts`) evaluates to `false` on the final attempt inside `processScanJob`. As a result, `processScanJob` resets `Scan.status` to `'pending'` and skips `cleanupFile(filePath)`. While `backend/worker.js:27-48` (`isFinalJobFailure`) subsequently marks the scan `'failed'` and deletes the file, it always overwrites `errorMessage` with `SCAN_ERROR_MESSAGES.GENERIC` instead of preserving `SCAN_ERROR_MESSAGES.TIMEOUT` when the final attempt timed out.
   - **Smallest fix:** In `backend/services/scanProcessor.js:105`, compare `(job.attemptsMade ?? 0) + 1 >= maxAttempts` (or pass/preserve `SCAN_ERROR_MESSAGES.TIMEOUT` in `worker.js` when `err?.message === SCAN_ERROR_MESSAGES.TIMEOUT`).

## Missing Tests

- Unit test in `backend/tests/scanProcessor.test.js` verifying that when `processScanJob` times out on the final attempt (`attemptsMade === 2` with `attempts: 3` in BullMQ v4), `Scan.errorMessage` is set to `SCAN_ERROR_MESSAGES.TIMEOUT` and the APK file is cleaned up.

## Unverified

- **Test suite (`npx --no-install vitest run`):** Could not run in this sandbox (`npx: command not found`).
- **Git diff (`git diff aa89822..HEAD`):** Could not run in this sandbox (`.git` is a gitfile pointing outside the sandbox).
