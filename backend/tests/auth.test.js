import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../app.js';
import User from '../models/User.js';
import { authLimiter } from '../routes/authRoutes.js';
import { errorHandler } from '../middlewares/errorHandler.js';
import { config } from '../config/env.js';

let mongod;

const resetAuthLimiter = () => {
    authLimiter.resetKey('::ffff:127.0.0.1');
    authLimiter.resetKey('127.0.0.1');
    authLimiter.resetKey('::1');
};

beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    await User.init();
});

afterAll(async () => {
    await mongoose.disconnect();
    if (mongod) {
        await mongod.stop();
    }
});

beforeEach(async () => {
    await User.deleteMany({});
    resetAuthLimiter();
});

describe('Auth endpoints and JWT hardening', () => {
    const validUser = {
        username: 'alice',
        email: 'alice@example.com',
        password: 'StrongPassword123!'
    };

    it('registers and logs in a user with HS256 1h JWT', async () => {
        const regRes = await request(app).post('/api/auth/register').send(validUser);

        expect(regRes.status).toBe(201);
        expect(regRes.body.username).toBe('alice');
        expect(regRes.body.email).toBe('alice@example.com');
        expect(regRes.body.password).toBeUndefined();
        expect(typeof regRes.body.token).toBe('string');

        const decodedComplete = jwt.decode(regRes.body.token, { complete: true });
        expect(decodedComplete.header.alg).toBe('HS256');
        expect(decodedComplete.payload.exp - decodedComplete.payload.iat).toBe(3600);

        const loginRes = await request(app).post('/api/auth/login').send({
            email: '  ALICE@example.com ',
            password: validUser.password
        });

        expect(loginRes.status).toBe(200);
        expect(loginRes.body.email).toBe('alice@example.com');
        expect(typeof loginRes.body.token).toBe('string');
    });

    it('rejects wrong password on login with 401', async () => {
        await request(app).post('/api/auth/register').send(validUser);

        const res = await request(app).post('/api/auth/login').send({
            email: validUser.email,
            password: 'WrongPassword123!'
        });

        expect(res.status).toBe(401);
        expect(res.body.error).toBe('Invalid email or password');
    });

    it('rejects short password and invalid email on register', async () => {
        const shortPass = await request(app).post('/api/auth/register').send({
            username: 'alice',
            email: 'alice@example.com',
            password: 'short'
        });
        expect(shortPass.status).toBe(400);

        const badEmail = await request(app).post('/api/auth/register').send({
            username: 'alice',
            email: 'not-an-email',
            password: 'StrongPassword123!'
        });
        expect(badEmail.status).toBe(400);
    });

    it('returns 409 on duplicate email or duplicate username', async () => {
        await request(app).post('/api/auth/register').send(validUser);

        const dupEmail = await request(app).post('/api/auth/register').send({
            username: 'alice2',
            email: validUser.email,
            password: 'StrongPassword123!'
        });
        expect(dupEmail.status).toBe(409);

        const dupUsername = await request(app).post('/api/auth/register').send({
            username: validUser.username,
            email: 'other@example.com',
            password: 'StrongPassword123!'
        });
        expect(dupUsername.status).toBe(409);
    });

    it('rejects NoSQL operator-injection objects on register and login', async () => {
        const regInject = await request(app).post('/api/auth/register').send({
            username: { $ne: null },
            email: 'alice@example.com',
            password: 'StrongPassword123!'
        });
        expect(regInject.status).toBe(400);

        const loginEmailInject = await request(app).post('/api/auth/login').send({
            email: { $gt: '' },
            password: 'StrongPassword123!'
        });
        expect(loginEmailInject.status).toBe(400);

        const loginPassInject = await request(app).post('/api/auth/login').send({
            email: 'alice@example.com',
            password: { $ne: '' }
        });
        expect(loginPassInject.status).toBe(400);
    });
});

describe('Auth middleware protection', () => {
    it('rejects missing or empty bearer tokens with 401', async () => {
        const missing = await request(app).get('/api/scans');
        expect(missing.status).toBe(401);

        const emptyBearer = await request(app)
            .get('/api/scans')
            .set('Authorization', 'Bearer ');
        expect(emptyBearer.status).toBe(401);
    });

    it('rejects invalid, wrong-alg, alg-none, expired, and deleted-user tokens', async () => {
        const badToken = await request(app)
            .get('/api/scans')
            .set('Authorization', 'Bearer not.a.valid.jwt');
        expect(badToken.status).toBe(401);

        const hs512Token = jwt.sign({ id: new mongoose.Types.ObjectId().toString() }, config.JWT_SECRET, {
            algorithm: 'HS512',
            expiresIn: '1h'
        });
        const wrongAlg = await request(app)
            .get('/api/scans')
            .set('Authorization', `Bearer ${hs512Token}`);
        expect(wrongAlg.status).toBe(401);

        const algNoneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
        const algNonePayload = Buffer.from(JSON.stringify({ id: new mongoose.Types.ObjectId().toString() })).toString('base64url');
        const algNone = await request(app)
            .get('/api/scans')
            .set('Authorization', `Bearer ${algNoneHeader}.${algNonePayload}.`);
        expect(algNone.status).toBe(401);

        const expiredToken = jwt.sign({ id: new mongoose.Types.ObjectId().toString() }, config.JWT_SECRET, {
            algorithm: 'HS256',
            expiresIn: -10
        });
        const expired = await request(app)
            .get('/api/scans')
            .set('Authorization', `Bearer ${expiredToken}`);
        expect(expired.status).toBe(401);

        const missingUserToken = jwt.sign(
            { id: new mongoose.Types.ObjectId().toString() },
            config.JWT_SECRET,
            { algorithm: 'HS256', expiresIn: '1h' }
        );
        const missingUser = await request(app)
            .get('/api/scans')
            .set('Authorization', `Bearer ${missingUserToken}`);
        expect(missingUser.status).toBe(401);
    });

    it('allows authenticated user with valid HS256 token', async () => {
        const regRes = await request(app).post('/api/auth/register').send({
            username: 'bob',
            email: 'bob@example.com',
            password: 'StrongPassword123!'
        });

        const authed = await request(app)
            .get('/api/scans')
            .set('Authorization', `Bearer ${regRes.body.token}`);
        expect(authed.status).toBe(200);
        expect(Array.isArray(authed.body)).toBe(true);
    });
});

describe('CORS allowlist and errorHandler', () => {
    it('allows configured CORS_ORIGINS and omits header for disallowed origins', async () => {
        const allowed = await request(app)
            .get('/api/health')
            .set('Origin', 'http://localhost:5173');
        expect(allowed.status).toBe(200);
        expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');

        const disallowed = await request(app)
            .get('/api/health')
            .set('Origin', 'https://evil.example');
        expect(disallowed.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('rejects malformed JSON without leaking parser details or stacks', async () => {
        const res = await request(app)
            .post('/api/auth/login')
            .set('Content-Type', 'application/json')
            .send('{"bad');

        expect(res.status).toBe(400);
        expect(res.body).toEqual({ error: 'Invalid JSON payload' });
        expect(res.body.stack).toBeUndefined();
    });

    it('hides stack traces and internal error messages outside development', () => {
        const prevEnv = process.env.NODE_ENV;
        const makeRes = () => {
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
            return res;
        };

        try {
            process.env.NODE_ENV = 'production';
            const prodRes = makeRes();
            errorHandler(new Error('internal secret details'), {}, prodRes, () => {});
            expect(prodRes.statusCode).toBe(500);
            expect(prodRes.body).toEqual({ error: 'Internal Server Error' });
            expect(prodRes.body.stack).toBeUndefined();

            process.env.NODE_ENV = 'development';
            const devRes = makeRes();
            errorHandler(new Error('debug failure'), {}, devRes, () => {});
            expect(devRes.statusCode).toBe(500);
            expect(devRes.body.error).toBe('debug failure');
            expect(devRes.body.stack).toBeDefined();
        } finally {
            process.env.NODE_ENV = prevEnv;
        }
    });
});
