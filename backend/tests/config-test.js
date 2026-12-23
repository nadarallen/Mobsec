import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// Empty cwd so dotenv can't pick up a developer's real backend/.env.
const cwd = mkdtempSync(path.join(tmpdir(), 'mobsec-config-'));
const envModule = new URL('../config/env.js', import.meta.url).href;
const seedScript = new URL('../seed.js', import.meta.url).pathname;

const run = (args, env) =>
    spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8', timeout: 20000 });
const loadConfig = (env) =>
    run(['--input-type=module', '-e',
        `const { config } = await import(${JSON.stringify(envModule)});
         console.log(JSON.stringify({ port: config.PORT, redis: config.REDIS_URL }));`], env);

const KEY = 'dummy-mobsf-value';
const JWT = 'dummy-jwt-value-at-least-32-characters';
// MONGO_URI, REDIS_URL and CORS_ORIGINS are required too since M1 (no defaults).
const BASE = {
    MONGO_URI: 'mongodb://127.0.0.1:27017/mobsfDB',
    REDIS_URL: 'redis://127.0.0.1:6379',
    CORS_ORIGINS: 'http://localhost:5173',
};

test('refuses to start without any secret and names both', () => {
    const r = loadConfig({});
    assert.notEqual(r.status, 0);
    assert.match(r.stderr,
        /Missing required environment variable\(s\): MOBSF_API_KEY, JWT_SECRET, MONGO_URI, REDIS_URL, CORS_ORIGINS\./);
});

for (const [name, env] of [
    ['MOBSF_API_KEY', { ...BASE, JWT_SECRET: JWT }],
    ['JWT_SECRET', { ...BASE, MOBSF_API_KEY: KEY }],
]) {
    test(`refuses to start without ${name} and prints no values`, () => {
        for (const blank of [{}, { [name]: '' }, { [name]: '   ' }]) {
            const r = loadConfig({ ...env, ...blank });
            assert.notEqual(r.status, 0);
            assert.match(r.stderr, new RegExp(`variable\\(s\\): ${name}\\.`));
            assert.doesNotMatch(r.stderr + r.stdout, /dummy-/);
        }
    });
}

test('loads with both secrets, using the documented defaults', () => {
    const r = loadConfig({ ...BASE, MOBSF_API_KEY: KEY, JWT_SECRET: JWT });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout), { port: 3001, redis: 'redis://127.0.0.1:6379' });
});

test('PORT overrides the default', () => {
    const r = loadConfig({ ...BASE, MOBSF_API_KEY: KEY, JWT_SECRET: JWT, PORT: '4321' });
    assert.equal(JSON.parse(r.stdout).port, 4321);
});

for (const [name, placeholder] of [
    ['MOBSF_API_KEY', 'your-secret-api-key'],
    ['JWT_SECRET', 'super-secret-jwt-key'],
]) {
    test(`refuses the public placeholder for ${name}`, () => {
        for (const value of [placeholder, ` ${placeholder} `]) {
            const r = loadConfig({ ...BASE, MOBSF_API_KEY: KEY, JWT_SECRET: JWT, [name]: value });
            assert.notEqual(r.status, 0);
            assert.match(r.stderr, new RegExp(`placeholder value in: ${name}\\.`));
            assert.doesNotMatch(r.stderr, new RegExp(placeholder));
        }
    });
}

const secrets = { ...BASE, MOBSF_API_KEY: KEY, JWT_SECRET: JWT };
const stub = new URL('./stub-db.js', import.meta.url).href;
const seed = (env) => run(['--import', stub, seedScript], { ...secrets, ...env });

test('seed script refuses to run without SEED_EMAIL and SEED_PASSWORD', () => {
    const r = run([seedScript], secrets);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /SEED_EMAIL and SEED_PASSWORD must both be set/);
});

test('seed script refuses to run in production', () => {
    const r = run([seedScript],
        { ...secrets, NODE_ENV: 'production', SEED_EMAIL: 'a@example.com', SEED_PASSWORD: 'dummy' });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /disabled when NODE_ENV=production/);
});

test('seed script connects to MONGO_URI', () => {
    const r = seed({ MONGO_URI: 'mongodb://127.0.0.1:1/other', SEED_EMAIL: 'a@example.com', SEED_PASSWORD: 'zq9x' });
    assert.match(r.stdout, /stub connect mongodb:\/\/127\.0\.0\.1:1\/other/);
});

test('seed script does not print a rejected password', () => {
    const r = seed({ SEED_EMAIL: 'a@example.com', SEED_PASSWORD: 'zq9x' });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /at least 10 characters/); // M1 raised the minimum from 6
    assert.doesNotMatch(r.stdout + r.stderr, /zq9x/);
});
