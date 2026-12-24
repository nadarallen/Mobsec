import { defineConfig } from 'vitest/config';
import { randomBytes } from 'node:crypto';

export default defineConfig({
    test: {
        environment: 'node',
        testTimeout: 30000,
        hookTimeout: 60000,
        setupFiles: ['./tests/setup.js'],
        env: {
            NODE_ENV: 'test',
            JWT_SECRET: randomBytes(32).toString('hex'),
            MOBSF_API_KEY: randomBytes(32).toString('hex'),
            MONGO_URI: 'mongodb://127.0.0.1:27017/mobsec-test-placeholder',
            REDIS_URL: 'redis://127.0.0.1:6379',
            CORS_ORIGINS: 'http://localhost:5173'
        }
    }
});
