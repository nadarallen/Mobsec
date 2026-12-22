import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');

test('compose has no default for any secret, even in comments', () => {
    assert.doesNotMatch(read('../../docker-compose.yml'), /\$\{(JWT_SECRET|MOBSF_API_KEY):?-/);
});

test('compose backend service uses the API port 3001', () => {
    const yml = read('../../docker-compose.yml');
    assert.match(yml, /"3001:3001"/);
    assert.match(yml, /PORT=3001/);
    assert.doesNotMatch(yml, /\b3000\b/);
});

test('env files, node_modules and uploads stay out of the image', () => {
    const ignored = read('../.dockerignore').split(/\r?\n/);
    for (const entry of ['**/.env*', '**/node_modules', 'uploads']) {
        assert.ok(ignored.includes(entry), `missing ${entry}`);
    }
});
