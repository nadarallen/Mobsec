import { describe, it, expect, vi, beforeEach } from 'vitest';
import util from 'node:util';

const mockPost = vi.fn();
vi.mock('axios', () => ({
    default: { post: (...args) => mockPost(...args) },
}));

vi.mock('fs', () => ({
    default: { createReadStream: vi.fn(() => 'mock-stream') },
    createReadStream: vi.fn(() => 'mock-stream'),
}));

const mockLogger = {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
};
vi.mock('../utils/logger.js', () => ({
    logger: mockLogger,
}));

const {
    analyzeAPK,
    UPLOAD_TIMEOUT_MS,
    SCAN_TIMEOUT_MS,
    REPORT_TIMEOUT_MS,
    MAX_CONTENT_LENGTH,
} = await import('../services/mobsfService.js');
const { config } = await import('../config/env.js');

const VALID_HASH = 'a'.repeat(32);

describe('mobsfService.analyzeAPK', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('performs upload, scan, and report_json in order with key, timeouts, limits, and signal', async () => {
        const controller = new AbortController();
        const onScanning = vi.fn();

        mockPost
            .mockResolvedValueOnce({
                data: { hash: VALID_HASH, scan_type: 'apk', file_name: 'app.apk' },
            })
            .mockResolvedValueOnce({ data: {} })
            .mockResolvedValueOnce({
                data: { appsec: { security_score: 75, high: [], warning: [], info: [], secure: [] }, secrets: [] },
            });

        const result = await analyzeAPK('/tmp/app.apk', {
            signal: controller.signal,
            onScanning,
        });

        expect(result.hash).toBe(VALID_HASH);
        expect(result.securityScore).toBe(75);
        expect(onScanning).toHaveBeenCalledTimes(1);
        expect(mockPost).toHaveBeenCalledTimes(3);

        const [url1, , cfg1] = mockPost.mock.calls[0];
        expect(url1).toBe(`${config.MOBSF_URL}/api/v1/upload`);
        expect(cfg1.headers.Authorization).toBe(config.MOBSF_API_KEY);
        expect(cfg1.timeout).toBe(UPLOAD_TIMEOUT_MS);
        expect(cfg1.maxRedirects).toBe(0);
        expect(cfg1.maxContentLength).toBe(MAX_CONTENT_LENGTH);
        expect(cfg1.maxBodyLength).toBe(Infinity);
        expect(cfg1.signal).toBe(controller.signal);

        const [url2, , cfg2] = mockPost.mock.calls[1];
        expect(url2).toBe(`${config.MOBSF_URL}/api/v1/scan`);
        expect(cfg2.headers.Authorization).toBe(config.MOBSF_API_KEY);
        expect(cfg2.timeout).toBe(SCAN_TIMEOUT_MS);
        expect(cfg2.maxRedirects).toBe(0);
        expect(cfg2.maxContentLength).toBe(MAX_CONTENT_LENGTH);
        expect(cfg2.signal).toBe(controller.signal);

        const [url3, , cfg3] = mockPost.mock.calls[2];
        expect(url3).toBe(`${config.MOBSF_URL}/api/v1/report_json`);
        expect(cfg3.headers.Authorization).toBe(config.MOBSF_API_KEY);
        expect(cfg3.timeout).toBe(REPORT_TIMEOUT_MS);
        expect(cfg3.maxRedirects).toBe(0);
        expect(cfg3.maxContentLength).toBe(MAX_CONTENT_LENGTH);
        expect(cfg3.signal).toBe(controller.signal);
    });

    it('marks 4xx (other than 408 and 429) as unrecoverable and never leaks API key', async () => {
        const axiosErr = new Error('Request failed with status code 400');
        axiosErr.response = { status: 400, data: { message: 'Bad APK' } };
        axiosErr.config = { headers: { Authorization: config.MOBSF_API_KEY } };
        mockPost.mockRejectedValueOnce(axiosErr);

        let caught;
        try {
            await analyzeAPK('/tmp/bad.apk');
        } catch (err) {
            caught = err;
        }

        expect(caught).toBeDefined();
        expect(caught.unrecoverable).toBe(true);
        expect(caught.statusCode).toBe(400);
        expect(JSON.stringify(caught)).not.toContain(config.MOBSF_API_KEY);
        expect(util.inspect(caught)).not.toContain(config.MOBSF_API_KEY);

        for (const call of mockLogger.error.mock.calls) {
            expect(call.join(' ')).not.toContain(config.MOBSF_API_KEY);
        }
    });

    it('treats 5xx as retryable (not unrecoverable) and never leaks API key', async () => {
        const axiosErr = new Error('Request failed with status code 502');
        axiosErr.response = { status: 502, data: 'Bad Gateway' };
        axiosErr.config = { headers: { Authorization: config.MOBSF_API_KEY } };
        mockPost.mockRejectedValueOnce(axiosErr);

        let caught;
        try {
            await analyzeAPK('/tmp/app.apk');
        } catch (err) {
            caught = err;
        }

        expect(caught).toBeDefined();
        expect(caught.unrecoverable).toBeUndefined();
        expect(caught.statusCode).toBe(502);
        expect(JSON.stringify(caught)).not.toContain(config.MOBSF_API_KEY);
        expect(util.inspect(caught)).not.toContain(config.MOBSF_API_KEY);
    });

    it('handles timeout errors cleanly without leaking API key', async () => {
        const axiosErr = new Error('timeout of 600000ms exceeded');
        axiosErr.code = 'ECONNABORTED';
        axiosErr.config = { headers: { Authorization: config.MOBSF_API_KEY } };
        mockPost.mockRejectedValueOnce(axiosErr);

        let caught;
        try {
            await analyzeAPK('/tmp/app.apk');
        } catch (err) {
            caught = err;
        }

        expect(caught).toBeDefined();
        expect(caught.code).toBe('ECONNABORTED');
        expect(JSON.stringify(caught)).not.toContain(config.MOBSF_API_KEY);
        expect(util.inspect(caught)).not.toContain(config.MOBSF_API_KEY);
    });

    it('rejects an invalid hash from MobSF as unrecoverable', async () => {
        mockPost.mockResolvedValueOnce({
            data: { hash: '../etc/passwd', scan_type: 'apk', file_name: 'app.apk' },
        });

        let caught;
        try {
            await analyzeAPK('/tmp/app.apk');
        } catch (err) {
            caught = err;
        }

        expect(caught).toBeDefined();
        expect(caught.unrecoverable).toBe(true);
        expect(mockPost).toHaveBeenCalledTimes(1);
    });
});
