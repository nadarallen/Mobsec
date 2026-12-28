import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import jwt from 'jsonwebtoken';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import User from '../models/User.js';
import Scan from '../models/Scan.js';
import { errorHandler } from '../middlewares/errorHandler.js';
import { scanQueue } from '../queues/scanQueue.js';
import { QUEUE_ENQUEUE_TIMEOUT_MS } from '../controllers/scanController.js';

let mongoServer;
let app;
let tempUploadDir;

const signToken = (userId) =>
    jwt.sign({ id: userId }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });

const buildMinimalApk = () => {
    const nameBuf = Buffer.from('AndroidManifest.xml', 'utf8');
    const localHeader = Buffer.alloc(30 + nameBuf.length);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(localHeader, 30);

    const centralHeader = Buffer.alloc(46 + nameBuf.length);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    nameBuf.copy(centralHeader, 46);

    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(1, 8);
    eocd.writeUInt16LE(1, 10);
    eocd.writeUInt32LE(centralHeader.length, 12);
    eocd.writeUInt32LE(localHeader.length, 16);

    return Buffer.concat([localHeader, centralHeader, eocd]);
};

beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    tempUploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mobsec-test-uploads-'));
    process.env.UPLOAD_DIR = tempUploadDir;
    const mod = await import('../app.js');
    app = mod.default;
});

afterEach(() => {
    vi.restoreAllMocks();
});

afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
    if (tempUploadDir && fs.existsSync(tempUploadDir)) {
        fs.rmSync(tempUploadDir, { recursive: true, force: true });
    }
});

describe('M2: TRUST_PROXY configuration', () => {
    it('does not enable trust proxy when TRUST_PROXY is 0 (default)', () => {
        expect(app.get('trust proxy')).toBe(false);
    });
});

describe('M3: NODE_ENV default and multipart error mapping', () => {
    it('defaults NODE_ENV to production when unset', async () => {
        vi.resetModules();
        const prev = process.env.NODE_ENV;
        delete process.env.NODE_ENV;
        const { config } = await import('../config/env.js');
        expect(config.NODE_ENV).toBe('production');
        process.env.NODE_ENV = prev;
    });

    it('omits stack trace when NODE_ENV is unset', () => {
        const prev = process.env.NODE_ENV;
        delete process.env.NODE_ENV;
        const res = {
            headersSent: false,
            statusCode: 0,
            body: null,
            status(code) {
                this.statusCode = code;
                return this;
            },
            json(payload) {
                this.body = payload;
                return this;
            }
        };
        errorHandler(new Error('boom'), {}, res, vi.fn());
        process.env.NODE_ENV = prev;

        expect(res.statusCode).toBe(500);
        expect(res.body).toEqual({ error: 'Internal Server Error' });
        expect(res.body.stack).toBeUndefined();
    });

    it.each([
        'Unexpected end of form',
        'Malformed part header',
        'Multipart: Boundary not found'
    ])('maps "%s" to 400 Invalid upload', (message) => {
        const res = {
            headersSent: false,
            statusCode: 0,
            body: null,
            status(code) {
                this.statusCode = code;
                return this;
            },
            json(payload) {
                this.body = payload;
                return this;
            }
        };
        errorHandler(new Error(message), {}, res, vi.fn());
        expect(res.statusCode).toBe(400);
        expect(res.body).toEqual({ error: 'Invalid upload' });
    });
});

describe('Rate limiting: scan status polling', () => {
    it('allows >100 GET /api/scans requests without exhausting general /api limit', async () => {
        const user = await User.create({
            username: 'Poller',
            email: 'poller@example.com',
            password: 'Password123!'
        });
        const token = signToken(user._id);

        for (let i = 0; i < 105; i++) {
            const res = await request(app)
                .get('/api/scans')
                .set('Authorization', `Bearer ${token}`);
            expect(res.status).toBe(200);
        }

        const health = await request(app).get('/api/health');
        expect(health.status).toBe(200);
    });
});

describe('M4, m1, m4: upload hardening, queue failure, and ownership', () => {
    it('returns 400 and leaves UPLOAD_DIR empty on truncated multipart body', async () => {
        const user = await User.create({
            username: 'TruncUser',
            email: 'trunc@example.com',
            password: 'Password123!'
        });
        const token = signToken(user._id);

        const res = await request(app)
            .post('/api/scans/upload')
            .set('Authorization', `Bearer ${token}`)
            .set('Content-Type', 'multipart/form-data; boundary=----testboundary')
            .send('------testboundary\r\nContent-Disposition: form-data; name="file"; filename="app.apk"\r\nContent-Type: application/vnd.android.package-archive\r\n\r\nPK\x03\x04partial');

        expect(res.status).toBe(400);
        expect(fs.readdirSync(tempUploadDir)).toEqual([]);
    });

    it('returns 400 when extra text fields are sent', async () => {
        const user = await User.create({
            username: 'FieldUser',
            email: 'field@example.com',
            password: 'Password123!'
        });
        const token = signToken(user._id);

        const res = await request(app)
            .post('/api/scans/upload')
            .set('Authorization', `Bearer ${token}`)
            .field('extra', 'not-allowed')
            .attach('file', buildMinimalApk(), {
                filename: 'app.apk',
                contentType: 'application/vnd.android.package-archive'
            });

        expect(res.status).toBe(400);
    });

    it('returns 503, marks scan failed, and cleans file when queue add fails', async () => {
        const user = await User.create({
            username: 'QueueFailUser',
            email: 'queuefail@example.com',
            password: 'Password123!'
        });
        const token = signToken(user._id);
        vi.spyOn(scanQueue, 'add').mockRejectedValue(new Error('Redis connection refused'));

        const res = await request(app)
            .post('/api/scans/upload')
            .set('Authorization', `Bearer ${token}`)
            .attach('file', buildMinimalApk(), {
                filename: 'app.apk',
                contentType: 'application/vnd.android.package-archive'
            });

        expect(res.status).toBe(503);
        expect(res.body).toEqual({ error: 'Scan queue is unavailable. Try again later.' });

        const scan = await Scan.findOne({ user: user._id });
        expect(scan.status).toBe('failed');
        expect(scan.errorMessage).toBe('Analysis failed. Please try again.');
        expect(fs.readdirSync(tempUploadDir)).toEqual([]);
    });

    it('returns 503, marks scan failed, and cleans file when queue add hangs', async () => {
        const user = await User.create({
            username: 'QueueHangUser',
            email: 'queuehang@example.com',
            password: 'Password123!'
        });
        const token = signToken(user._id);
        vi.spyOn(scanQueue, 'add').mockReturnValue(new Promise(() => {}));

        // Real timers: the request itself needs them, so this waits the full timeout.
        const started = Date.now();
        const res = await request(app)
            .post('/api/scans/upload')
            .set('Authorization', `Bearer ${token}`)
            .attach('file', buildMinimalApk(), {
                filename: 'app.apk',
                contentType: 'application/vnd.android.package-archive'
            });

        expect(Date.now() - started).toBeGreaterThanOrEqual(QUEUE_ENQUEUE_TIMEOUT_MS - 50);
        expect(res.status).toBe(503);
        expect(res.body).toEqual({ error: 'Scan queue is unavailable. Try again later.' });

        const scan = await Scan.findOne({ user: user._id });
        expect(scan.status).toBe('failed');
        expect(scan.errorMessage).toBe('Analysis failed. Please try again.');
        expect(fs.readdirSync(tempUploadDir)).toEqual([]);
    });

    it('preserves UTF-8 non-ASCII characters in uploaded fileName', async () => {
        const user = await User.create({
            username: 'Utf8User',
            email: 'utf8@example.com',
            password: 'Password123!'
        });
        const token = signToken(user._id);
        vi.spyOn(scanQueue, 'add').mockResolvedValue({ id: 'job-utf8' });

        const res = await request(app)
            .post('/api/scans/upload')
            .set('Authorization', `Bearer ${token}`)
            .attach('file', buildMinimalApk(), {
                filename: 'análisis-アプリ.apk',
                contentType: 'application/vnd.android.package-archive'
            });

        expect(res.status).toBe(202);
        const scan = await Scan.findById(res.body.scanId);
        expect(scan.fileName).toBe('análisis-アプリ.apk');
    });

    it('returns 404 Scan not found when another user requests status or download', async () => {
        const owner = await User.create({
            username: 'Owner',
            email: 'owner@example.com',
            password: 'Password123!'
        });
        const other = await User.create({
            username: 'Other',
            email: 'other@example.com',
            password: 'Password123!'
        });
        const scan = await Scan.create({
            user: owner._id,
            fileName: 'secret.apk',
            status: 'completed',
            mobsfReportUrl: 'fake_report.pdf'
        });
        const otherToken = signToken(other._id);

        const statusRes = await request(app)
            .get(`/api/scans/${scan._id}`)
            .set('Authorization', `Bearer ${otherToken}`);
        expect(statusRes.status).toBe(404);
        expect(statusRes.body).toEqual({ error: 'Scan not found' });

        const downloadRes = await request(app)
            .get(`/api/scans/${scan._id}/download`)
            .set('Authorization', `Bearer ${otherToken}`);
        expect(downloadRes.status).toBe(404);
        expect(downloadRes.body).toEqual({ error: 'Scan not found' });
    });
});
