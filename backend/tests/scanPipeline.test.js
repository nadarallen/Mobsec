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
import { scanQueue } from '../queues/scanQueue.js';
import { resolveSafeUploadPath } from '../utils/fileHelpers.js';

let mongoServer;
let app;
let tempUploadDir;

const signToken = (userId) =>
    jwt.sign({ id: userId }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });

/**
 * Builds a minimal valid ZIP buffer with stored (uncompressed) entries.
 */
function buildZip(entries) {
    const localParts = [];
    const cdParts = [];
    let offset = 0;

    for (const { name, data = Buffer.alloc(0) } of entries) {
        const nameBuf = Buffer.from(name, 'utf8');
        const local = Buffer.alloc(30 + nameBuf.length + data.length);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(20, 4);
        local.writeUInt32LE(data.length, 18);
        local.writeUInt32LE(data.length, 22);
        local.writeUInt16LE(nameBuf.length, 26);
        nameBuf.copy(local, 30);
        data.copy(local, 30 + nameBuf.length);
        localParts.push(local);

        const cd = Buffer.alloc(46 + nameBuf.length);
        cd.writeUInt32LE(0x02014b50, 0);
        cd.writeUInt16LE(20, 4);
        cd.writeUInt16LE(20, 6);
        cd.writeUInt32LE(data.length, 20);
        cd.writeUInt32LE(data.length, 24);
        cd.writeUInt16LE(nameBuf.length, 28);
        cd.writeUInt32LE(offset, 42);
        nameBuf.copy(cd, 46);
        cdParts.push(cd);

        offset += local.length;
    }

    const cdBuf = Buffer.concat(cdParts);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(entries.length, 8);
    eocd.writeUInt16LE(entries.length, 10);
    eocd.writeUInt32LE(cdBuf.length, 12);
    eocd.writeUInt32LE(offset, 16);

    return Buffer.concat([...localParts, cdBuf, eocd]);
}

beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    tempUploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mobsec-m2-uploads-'));
    process.env.UPLOAD_DIR = tempUploadDir;
    const mod = await import('../app.js');
    app = mod.default;
});

afterEach(async () => {
    vi.clearAllMocks();
    await Scan.deleteMany({});
    await User.deleteMany({});
    for (const entry of fs.readdirSync(tempUploadDir)) {
        fs.rmSync(path.join(tempUploadDir, entry), { recursive: true, force: true });
    }
});

afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
    if (tempUploadDir && fs.existsSync(tempUploadDir)) {
        fs.rmSync(tempUploadDir, { recursive: true, force: true });
    }
});

describe('M2: APK upload validation', () => {
    const createAuthedUser = async () => {
        const user = await User.create({
            username: `u_${Date.now()}_${Math.random()}`,
            email: `u_${Date.now()}_${Math.random()}@example.com`,
            password: 'Password123!'
        });
        return { user, token: signToken(user._id) };
    };

    it('accepts a valid APK with root AndroidManifest.xml', async () => {
        const { token } = await createAuthedUser();
        const apkBuf = buildZip([{ name: 'AndroidManifest.xml', data: Buffer.from('manifest') }]);

        const res = await request(app)
            .post('/api/scans/upload')
            .set('Authorization', `Bearer ${token}`)
            .attach('file', apkBuf, 'valid.apk');

        expect(res.status).toBe(202);
        expect(scanQueue.add).toHaveBeenCalledTimes(1);
        expect(await Scan.countDocuments()).toBe(1);
    });

    const invalidCases = [
        ['no manifest', () => buildZip([{ name: 'classes.dex', data: Buffer.from('dex') }])],
        ['manifest in subfolder only', () => buildZip([{ name: 'x/AndroidManifest.xml', data: Buffer.from('m') }])],
        ['truncated ZIP', () => buildZip([{ name: 'AndroidManifest.xml' }]).subarray(0, 20)],
        ['central directory offset beyond file', () => {
            const buf = buildZip([{ name: 'AndroidManifest.xml' }]);
            buf.writeUInt32LE(buf.length + 500, buf.length - 6);
            return buf;
        }],
        ['huge entry count', () => {
            const buf = buildZip([{ name: 'AndroidManifest.xml' }]);
            // 0xffff triggers ZIP64/limit refusal
            buf.writeUInt16LE(0xffff, buf.length - 12);
            return buf;
        }],
        ['text file with .apk extension', () => Buffer.from('not a zip file at all')]
    ];

    it.each(invalidCases)('rejects %s with 400 and leaves no file or scan', async (_label, makeBuf) => {
        const { token } = await createAuthedUser();
        const res = await request(app)
            .post('/api/scans/upload')
            .set('Authorization', `Bearer ${token}`)
            .attach('file', makeBuf(), 'bad.apk');

        expect(res.status).toBe(400);
        expect(res.body.error).toBe('This file is not a valid APK.');
        expect(scanQueue.add).not.toHaveBeenCalled();
        expect(await Scan.countDocuments()).toBe(0);
        expect(fs.readdirSync(tempUploadDir)).toEqual([]);
    });
});

describe('M2: :id validation and ownership checks', () => {
    it('returns 400 Invalid identifier for non-24-hex :id on status and download', async () => {
        const user = await User.create({
            username: 'idcheck',
            email: 'idcheck@example.com',
            password: 'Password123!'
        });
        const token = signToken(user._id);

        for (const badId of ['not-an-id', '123456789012']) {
            const statusRes = await request(app)
                .get(`/api/scans/${badId}`)
                .set('Authorization', `Bearer ${token}`);
            expect(statusRes.status).toBe(400);
            expect(statusRes.body.error).toBe('Invalid identifier');

            const dlRes = await request(app)
                .get(`/api/scans/${badId}/download`)
                .set('Authorization', `Bearer ${token}`);
            expect(dlRes.status).toBe(400);
            expect(dlRes.body.error).toBe('Invalid identifier');
        }
    });

    it('prevents user B from reading, listing, or downloading user A scan', async () => {
        const userA = await User.create({ username: 'userA', email: 'a@example.com', password: 'Password123!' });
        const userB = await User.create({ username: 'userB', email: 'b@example.com', password: 'Password123!' });
        const tokenB = signToken(userB._id);

        fs.writeFileSync(path.join(tempUploadDir, 'report-a.pdf'), 'pdf-bytes');
        const scanA = await Scan.create({
            user: userA._id,
            fileName: 'appA.apk',
            status: 'completed',
            mobsfReportUrl: 'report-a.pdf'
        });

        const listRes = await request(app).get('/api/scans').set('Authorization', `Bearer ${tokenB}`);
        expect(listRes.status).toBe(200);
        expect(listRes.body).toEqual([]);

        const statusRes = await request(app).get(`/api/scans/${scanA._id}`).set('Authorization', `Bearer ${tokenB}`);
        expect(statusRes.status).toBe(404);

        const dlRes = await request(app).get(`/api/scans/${scanA._id}/download`).set('Authorization', `Bearer ${tokenB}`);
        expect(dlRes.status).toBe(404);
    });
});

describe('M2: report download path safety', () => {
    it('rejects traversal, absolute paths, sibling-prefix dirs, symlinks out, and directories', async () => {
        const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mobsec-m2-outside-'));
        const siblingDir = `${tempUploadDir}-old`;
        fs.mkdirSync(siblingDir, { recursive: true });
        try {
            const outsideFile = path.join(outsideDir, 'secret.pdf');
            fs.writeFileSync(outsideFile, 'secret');
            fs.writeFileSync(path.join(siblingDir, 'old.pdf'), 'old');
            fs.symlinkSync(outsideFile, path.join(tempUploadDir, 'link-out.pdf'));
            fs.mkdirSync(path.join(tempUploadDir, 'subdir'));
            fs.writeFileSync(path.join(tempUploadDir, 'ok.pdf'), 'ok');

            expect(await resolveSafeUploadPath(tempUploadDir, '../secret.pdf')).toBeNull();
            expect(await resolveSafeUploadPath(tempUploadDir, outsideFile)).toBeNull();
            expect(await resolveSafeUploadPath(tempUploadDir, `../${path.basename(siblingDir)}/old.pdf`)).toBeNull();
            expect(await resolveSafeUploadPath(tempUploadDir, 'link-out.pdf')).toBeNull();
            expect(await resolveSafeUploadPath(tempUploadDir, 'subdir')).toBeNull();
            expect(await resolveSafeUploadPath(tempUploadDir, 'ok.pdf')).toBe(
                fs.realpathSync(path.join(tempUploadDir, 'ok.pdf'))
            );
        } finally {
            fs.rmSync(outsideDir, { recursive: true, force: true });
            fs.rmSync(siblingDir, { recursive: true, force: true });
        }
    });
});
