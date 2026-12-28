import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');

test('compose has no default for any secret, even in comments', () => {
    assert.doesNotMatch(
        read('../../docker-compose.yml'),
        /\$\{(JWT_SECRET|MOBSF_API_KEY|MONGO_INITDB_ROOT_PASSWORD|REDIS_PASSWORD):?-/
    );
});

test('compose defines all services, uses API port 3001, and publishes only frontend', () => {
    const yml = read('../../docker-compose.yml');
    for (const service of ['api:', 'worker:', 'frontend:', 'mongo:', 'redis:', 'mobsf:']) {
        assert.ok(yml.includes(service), `missing service ${service}`);
    }
    assert.match(yml, /127\.0\.0\.1:\$\{FRONTEND_PORT:-8080\}:8080/);
    assert.match(yml, /PORT:\s*3001/);
    assert.doesNotMatch(yml, /\b3000\b/);
});

test('env files, node_modules, uploads and tests stay out of the backend image', () => {
    const ignored = read('../.dockerignore').split(/\r?\n/);
    for (const entry of ['**/.env*', '**/node_modules', 'uploads', 'tests']) {
        assert.ok(ignored.includes(entry), `missing ${entry}`);
    }
});
