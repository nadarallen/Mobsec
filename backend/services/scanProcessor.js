import fsPromises from 'node:fs/promises';
import path from 'node:path';
import { UnrecoverableError } from 'bullmq';
import { config } from '../config/env.js';
import Scan from '../models/Scan.js';
import { analyzeAPK, calculateAI_RiskScore } from './mobsfService.js';
import { generateExecutivePDF } from './pdfService.js';
import { cleanupFile } from '../utils/fileHelpers.js';
import { SCAN_ERROR_MESSAGES } from '../utils/errorMessages.js';
import { logger } from '../utils/logger.js';

export const isFinalJobFailure = (job, err) => {
    const maxAttempts = job?.opts?.attempts ?? 1;
    return (
        err instanceof UnrecoverableError ||
        err?.name === 'UnrecoverableError' ||
        err?.message === 'job stalled more than allowable limit' ||
        (job?.attemptsMade ?? 0) >= maxAttempts
    );
};

export const processScanJob = async (job) => {
    const { scanId, filePath } = job.data;

    const existingScan = await Scan.findById(scanId);
    if (!existingScan) {
        return;
    }
    if (existingScan.status === 'completed' || existingScan.status === 'failed') {
        await cleanupFile(filePath);
        return;
    }

    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => {
        timedOut = true;
        controller.abort();
    }, config.SCAN_JOB_TIMEOUT_MS);

    try {
        await Scan.findByIdAndUpdate(scanId, { status: 'uploading' });

        if (controller.signal.aborted) {
            throw new Error('Scan job timed out');
        }

        const mobsfResult = await analyzeAPK(filePath, {
            signal: controller.signal,
            onScanning: async () => {
                if (controller.signal.aborted) return;
                await Scan.findByIdAndUpdate(scanId, { status: 'scanning' });
            }
        });

        if (controller.signal.aborted) {
            throw new Error('Scan job timed out');
        }

        const riskProfile = calculateAI_RiskScore(mobsfResult.securityScore);

        const pdfFileName = `${scanId}_report.pdf`;
        const pdfPath = path.resolve(config.UPLOAD_DIR, pdfFileName);
        const tmpPdfPath = `${pdfPath}.tmp`;

        await generateExecutivePDF(mobsfResult, riskProfile, tmpPdfPath);

        if (controller.signal.aborted) {
            await cleanupFile(tmpPdfPath);
            throw new Error('Scan job timed out');
        }

        await fsPromises.rename(tmpPdfPath, pdfPath);

        if (controller.signal.aborted) {
            throw new Error('Scan job timed out');
        }

        await Scan.findByIdAndUpdate(scanId, {
            status: 'completed',
            fileHash: mobsfResult.hash,
            securityScore: mobsfResult.securityScore,
            criticalVulnerabilities: mobsfResult.criticalVulnerabilities,
            exposedSecrets: mobsfResult.exposedSecrets,
            severityCounts: mobsfResult.severityCounts,
            owaspCounts: mobsfResult.owaspCounts,
            mobsfReportUrl: pdfFileName
        });

        await cleanupFile(filePath);
    } catch (error) {
        logger.error(`Scan ${scanId} failed: ${error.message}`);

        const isUnrecoverable =
            error instanceof UnrecoverableError ||
            error?.unrecoverable === true ||
            error?.code === 'ENOENT';

        const maxAttempts = job.opts?.attempts ?? 1;
        // BullMQ increments attemptsMade when a try starts, so 1..maxAttempts
        const isLastAttempt = (job.attemptsMade ?? 0) >= maxAttempts;
        const userMessage = timedOut
            ? SCAN_ERROR_MESSAGES.TIMEOUT
            : SCAN_ERROR_MESSAGES.GENERIC;

        if (isUnrecoverable || isLastAttempt) {
            await Scan.findByIdAndUpdate(scanId, {
                status: 'failed',
                errorMessage: userMessage
            });
            await cleanupFile(filePath);

            if (isUnrecoverable && !(error instanceof UnrecoverableError)) {
                throw new UnrecoverableError(userMessage);
            }
            throw new Error(userMessage);
        }

        // Retryable error: keep the APK and reset status to pending
        await Scan.findByIdAndUpdate(scanId, { status: 'pending' });
        throw new Error(userMessage);
    } finally {
        clearTimeout(timeoutId);
    }
};
