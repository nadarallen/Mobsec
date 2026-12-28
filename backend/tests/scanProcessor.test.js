import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UnrecoverableError } from 'bullmq';

const mockFindById = vi.fn();
const mockFindByIdAndUpdate = vi.fn();
vi.mock('../models/Scan.js', () => ({
    default: {
        findById: (...args) => mockFindById(...args),
        findByIdAndUpdate: (...args) => mockFindByIdAndUpdate(...args),
    },
}));

const mockAnalyzeAPK = vi.fn();
const mockCalculateRisk = vi.fn(() => ({ category: 'Low Risk', msg: 'ok' }));
vi.mock('../services/mobsfService.js', () => ({
    analyzeAPK: (...args) => mockAnalyzeAPK(...args),
    calculateAI_RiskScore: (...args) => mockCalculateRisk(...args),
}));

const mockGeneratePDF = vi.fn().mockResolvedValue(undefined);
vi.mock('../services/pdfService.js', () => ({
    generateExecutivePDF: (...args) => mockGeneratePDF(...args),
}));

const mockCleanupFile = vi.fn().mockResolvedValue(undefined);
vi.mock('../utils/fileHelpers.js', () => ({
    cleanupFile: (...args) => mockCleanupFile(...args),
}));

const mockRename = vi.fn().mockResolvedValue(undefined);
vi.mock('node:fs/promises', () => ({
    default: { rename: (...args) => mockRename(...args) },
    rename: (...args) => mockRename(...args),
}));

vi.mock('../utils/logger.js', () => ({
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const { processScanJob, isFinalJobFailure } = await import('../services/scanProcessor.js');
const { SCAN_ERROR_MESSAGES } = await import('../utils/errorMessages.js');
const { config } = await import('../config/env.js');

describe('scanProcessor.processScanJob', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('returns cleanly when scan is missing', async () => {
        mockFindById.mockResolvedValueOnce(null);

        await processScanJob({
            data: { scanId: '507f1f77bcf86cd799439011', filePath: '/tmp/a.apk' },
            opts: { attempts: 3 },
            attemptsMade: 1,
        });

        expect(mockAnalyzeAPK).not.toHaveBeenCalled();
        expect(mockCleanupFile).not.toHaveBeenCalled();
    });

    it('completes scan, renames tmp PDF, and cleans up APK on success', async () => {
        mockFindById.mockResolvedValueOnce({ _id: '507f1f77bcf86cd799439011', status: 'pending' });
        mockAnalyzeAPK.mockResolvedValueOnce({
            hash: 'a'.repeat(32),
            securityScore: 85,
            criticalVulnerabilities: 0,
            exposedSecrets: 0,
            severityCounts: { high: 0, warning: 0, info: 1, secure: 2 },
            owaspCounts: {},
        });

        await processScanJob({
            data: { scanId: '507f1f77bcf86cd799439011', filePath: '/tmp/a.apk' },
            opts: { attempts: 3 },
            attemptsMade: 1,
        });

        expect(mockRename).toHaveBeenCalledTimes(1);
        expect(mockFindByIdAndUpdate).toHaveBeenCalledWith(
            '507f1f77bcf86cd799439011',
            expect.objectContaining({ status: 'completed' })
        );
        expect(mockCleanupFile).toHaveBeenCalledWith('/tmp/a.apk');
    });

    it('keeps APK and resets status to pending on first retryable error', async () => {
        mockFindById.mockResolvedValueOnce({ _id: '507f1f77bcf86cd799439011', status: 'pending' });
        mockAnalyzeAPK.mockRejectedValueOnce(new Error('MobSF 502'));

        await expect(
            processScanJob({
                data: { scanId: '507f1f77bcf86cd799439011', filePath: '/tmp/a.apk' },
                opts: { attempts: 3 },
                attemptsMade: 1,
            })
        ).rejects.toThrow(SCAN_ERROR_MESSAGES.GENERIC);

        expect(mockCleanupFile).not.toHaveBeenCalled();
        expect(mockFindByIdAndUpdate).toHaveBeenCalledWith(
            '507f1f77bcf86cd799439011',
            { status: 'pending' }
        );
    });

    it('keeps APK and resets status to pending on second retryable error of three', async () => {
        mockFindById.mockResolvedValueOnce({ _id: '507f1f77bcf86cd799439011', status: 'pending' });
        mockAnalyzeAPK.mockRejectedValueOnce(new Error('MobSF 502'));

        await expect(
            processScanJob({
                data: { scanId: '507f1f77bcf86cd799439011', filePath: '/tmp/a.apk' },
                opts: { attempts: 3 },
                attemptsMade: 2,
            })
        ).rejects.toThrow(SCAN_ERROR_MESSAGES.GENERIC);

        expect(mockCleanupFile).not.toHaveBeenCalled();
        expect(mockFindByIdAndUpdate).toHaveBeenCalledWith(
            '507f1f77bcf86cd799439011',
            { status: 'pending' }
        );
    });

    it('cleans up APK and marks failed with generic message on last attempt', async () => {
        mockFindById.mockResolvedValueOnce({ _id: '507f1f77bcf86cd799439011', status: 'pending' });
        mockAnalyzeAPK.mockRejectedValueOnce(new Error('MobSF 502'));

        await expect(
            processScanJob({
                data: { scanId: '507f1f77bcf86cd799439011', filePath: '/tmp/a.apk' },
                opts: { attempts: 3 },
                attemptsMade: 3,
            })
        ).rejects.toThrow(SCAN_ERROR_MESSAGES.GENERIC);

        expect(mockCleanupFile).toHaveBeenCalledWith('/tmp/a.apk');
        expect(mockFindByIdAndUpdate).toHaveBeenCalledWith(
            '507f1f77bcf86cd799439011',
            { status: 'failed', errorMessage: SCAN_ERROR_MESSAGES.GENERIC }
        );
    });

    it('cleans up APK and throws UnrecoverableError on unrecoverable error', async () => {
        mockFindById.mockResolvedValueOnce({ _id: '507f1f77bcf86cd799439011', status: 'pending' });
        const err = new Error('Bad APK');
        err.unrecoverable = true;
        mockAnalyzeAPK.mockRejectedValueOnce(err);

        await expect(
            processScanJob({
                data: { scanId: '507f1f77bcf86cd799439011', filePath: '/tmp/a.apk' },
                opts: { attempts: 3 },
                attemptsMade: 1,
            })
        ).rejects.toBeInstanceOf(UnrecoverableError);

        expect(mockCleanupFile).toHaveBeenCalledWith('/tmp/a.apk');
        expect(mockFindByIdAndUpdate).toHaveBeenCalledWith(
            '507f1f77bcf86cd799439011',
            { status: 'failed', errorMessage: SCAN_ERROR_MESSAGES.GENERIC }
        );
    });

    it('aborts hanging MobSF client on job timeout and stores timeout message on final attempt', async () => {
        vi.useFakeTimers();
        mockFindById.mockResolvedValueOnce({ _id: '507f1f77bcf86cd799439011', status: 'pending' });
        mockAnalyzeAPK.mockImplementationOnce((_filePath, { signal }) => {
            return new Promise((_resolve, reject) => {
                signal.addEventListener('abort', () => reject(new Error('aborted')));
            });
        });

        const jobPromise = processScanJob({
            data: { scanId: '507f1f77bcf86cd799439011', filePath: '/tmp/a.apk' },
            opts: { attempts: 1 },
            attemptsMade: 1,
        });
        const expectation = expect(jobPromise).rejects.toThrow(SCAN_ERROR_MESSAGES.TIMEOUT);

        await vi.advanceTimersByTimeAsync(config.SCAN_JOB_TIMEOUT_MS + 10);
        await expectation;

        expect(mockFindByIdAndUpdate).toHaveBeenCalledWith(
            '507f1f77bcf86cd799439011',
            { status: 'failed', errorMessage: SCAN_ERROR_MESSAGES.TIMEOUT }
        );
        expect(mockCleanupFile).toHaveBeenCalledWith('/tmp/a.apk');
        vi.useRealTimers();
    });
});

describe('isFinalJobFailure', () => {
    it('returns false when attempts remain for a normal error', () => {
        expect(isFinalJobFailure({ opts: { attempts: 3 }, attemptsMade: 1 }, new Error('502'))).toBe(false);
        expect(isFinalJobFailure({ opts: { attempts: 3 }, attemptsMade: 2 }, new Error('502'))).toBe(false);
    });

    it('returns true when attemptsMade reaches max attempts', () => {
        expect(isFinalJobFailure({ opts: { attempts: 3 }, attemptsMade: 3 }, new Error('502'))).toBe(true);
    });

    it('returns true for UnrecoverableError even before max attempts', () => {
        expect(
            isFinalJobFailure({ opts: { attempts: 3 }, attemptsMade: 1 }, new UnrecoverableError('bad'))
        ).toBe(true);
    });

    it('returns true when job stalled more than allowable limit', () => {
        expect(
            isFinalJobFailure(
                { opts: { attempts: 3 }, attemptsMade: 1 },
                new Error('job stalled more than allowable limit')
            )
        ).toBe(true);
    });
});
