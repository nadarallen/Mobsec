import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';

const secret = randomBytes(32).toString('hex');
process.env.JWT_SECRET = secret;
process.env.MOBSF_API_KEY = randomBytes(16).toString('hex');
// Required by config/env.js since M1; no connection is made in this test.
process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/mobsec-test';
process.env.REDIS_URL = 'redis://127.0.0.1:6379';
process.env.CORS_ORIGINS = 'http://localhost:5173';
process.env.NODE_ENV = 'production'; // keeps the logger off the console

let User, protect, loginUser;
before(async () => {
    ({ default: User } = await import('../models/User.js'));
    ({ protect } = await import('../middlewares/authMiddleware.js'));
    ({ loginUser } = await import('../controllers/authController.js'));
    // No database: stub the two lookups.
    User.findById = () => ({ select: async () => ({ _id: 'u1' }) });
    User.findOne = () => ({
        select: async () => ({ _id: 'u1', matchPassword: async () => true }),
    });
});

const response = () => ({
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
});

const authorise = async (token) => {
    const res = response();
    let passed = false;
    await protect({ headers: { authorization: `Bearer ${token}` } }, res, () => { passed = true; });
    return { passed, status: res.statusCode };
};

test('login signs the token with the configured JWT_SECRET', async () => {
    const res = response();
    await loginUser({ body: { email: 'a@example.com', password: 'x' } }, res, assert.fail);
    assert.equal(jwt.verify(res.body.token, secret).id, 'u1');
});

test('protect accepts a token signed with the configured secret', async () => {
    assert.deepEqual(await authorise(jwt.sign({ id: 'u1' }, secret)), { passed: true, status: 200 });
});

test('protect rejects a token signed with any other secret', async (t) => {
    t.mock.method(console, 'error', () => {});
    const forged = jwt.sign({ id: 'u1' }, randomBytes(32).toString('hex'));
    assert.deepEqual(await authorise(forged), { passed: false, status: 401 });
});

for (const authorization of ['Bearer', 'Bearer  x', 'Bearertoken']) {
    test(`header ${JSON.stringify(authorization)} gets exactly one 401`, async (t) => {
        t.mock.method(console, 'error', () => {});
        let sends = 0;
        const res = response();
        res.json = function (body) { sends += 1; this.body = body; return this; };
        await protect({ headers: { authorization } }, res, assert.fail);
        assert.deepEqual([res.statusCode, sends], [401, 1]);
    });
}
