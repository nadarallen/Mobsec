import { describe, it, expect } from 'vitest';
import { spawnSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('Environment validation on startup', () => {
    it('exits with a clear error when required env vars are missing', () => {
        const result = spawnSync(process.execPath, ['-e', "import('./app.js')"], {
            cwd: backendDir,
            env: { PATH: process.env.PATH },
            encoding: 'utf8'
        });

        expect(result.status).toBe(1);
        expect(result.stderr).toContain('Invalid environment configuration');
        expect(result.stderr).toContain('JWT_SECRET');
        expect(result.stderr).toContain('MOBSF_API_KEY');
        expect(result.stderr).toContain('MONGO_URI');
        expect(result.stderr).toContain('REDIS_URL');
        expect(result.stderr).toContain('CORS_ORIGINS');
    });

    it('exits with a clear error when JWT_SECRET is shorter than 32 chars', () => {
        const result = spawnSync(process.execPath, ['-e', "import('./config/env.js')"], {
            cwd: backendDir,
            env: {
                PATH: process.env.PATH,
                JWT_SECRET: 'too-short',
                MOBSF_API_KEY: 'key',
                MONGO_URI: 'mongodb://127.0.0.1:27017/test',
                REDIS_URL: 'redis://127.0.0.1:6379',
                CORS_ORIGINS: 'http://localhost:5173'
            },
            encoding: 'utf8'
        });

        expect(result.status).toBe(1);
        expect(result.stderr).toContain('JWT_SECRET');
        expect(result.stderr).toContain('32');
    });
});
