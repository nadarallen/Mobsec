import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        environment: 'node',
        testTimeout: 30000,
        hookTimeout: 60000,
        setupFiles: ['./tests/setup.js'],
        env: {
            NODE_ENV: 'test',
            JWT_SECRET: 'test-jwt-secret-that-is-at-least-32-chars-long', // gitleaks:allow (test-only value)
            MOBSF_API_KEY: 'test-mobsf-key',
            MONGO_URI: 'mongodb://127.0.0.1:27017/mobsec-test-placeholder',
            REDIS_URL: 'redis://127.0.0.1:6379',
            CORS_ORIGINS: 'http://localhost:5173'
        }
    }
});
