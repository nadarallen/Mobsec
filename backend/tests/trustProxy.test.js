import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';

vi.hoisted(() => {
    process.env.TRUST_PROXY = '1';
});

const { default: app } = await import('../app.js');

describe('TRUST_PROXY=1', () => {
    it('rate limits each forwarded client separately', async () => {
        const call = (ip) => request(app).get('/api/unknown').set('X-Forwarded-For', ip);

        for (let i = 0; i < 100; i++) {
            expect((await call('203.0.113.1')).status).toBe(404);
        }

        expect((await call('203.0.113.1')).status).toBe(429);
        expect((await call('203.0.113.2')).status).toBe(404);
    });
});
