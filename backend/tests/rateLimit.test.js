import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { authLimiter } from '../routes/authRoutes.js';

describe('Auth rate limiter', () => {
    beforeEach(() => {
        authLimiter.resetKey('::ffff:127.0.0.1');
        authLimiter.resetKey('127.0.0.1');
        authLimiter.resetKey('::1');
    });

    it('returns 429 after 10 requests to /api/auth', async () => {
        for (let i = 0; i < 10; i++) {
            const res = await request(app).post('/api/auth/login').send({ email: 'bad' });
            expect(res.status).toBe(400);
        }

        const limited = await request(app).post('/api/auth/login').send({ email: 'bad' });
        expect(limited.status).toBe(429);
        expect(limited.body.error).toMatch(/too many/i);
    });
});

describe('General API rate limiter', () => {
    it('counts GET /api/scansZZ toward the general /api limit', async () => {
        expect((await request(app).get('/api/scansZZ')).status).toBe(404);
        for (let i = 0; i < 99; i++) {
            await request(app).get('/api/scansZZ');
        }

        const limited = await request(app).get('/api/scansZZ');
        expect(limited.status).toBe(429);
        expect(limited.body.error).toMatch(/too many/i);
    });
});
