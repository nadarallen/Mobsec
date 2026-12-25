import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const collectJsFiles = (dir, base = dir) => {
    const entries = readdirSync(dir, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
        if (entry.name === 'node_modules') continue;
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            files.push(...collectJsFiles(fullPath, base));
        } else if (entry.isFile() && entry.name.endsWith('.js')) {
            files.push(path.relative(base, fullPath));
        }
    }
    return files;
};

describe('backend syntax check', () => {
    it.each(collectJsFiles(backendDir))('%s passes node --check', (file) => {
        const result = spawnSync(process.execPath, ['--check', file], {
            cwd: backendDir,
            encoding: 'utf8'
        });
        expect(result.status, result.stderr).toBe(0);
    });
});
