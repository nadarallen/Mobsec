import dotenv from 'dotenv';
dotenv.config();

// Secrets have no built-in fallback: the process must not start without them.
const REQUIRED = ['MOBSF_API_KEY', 'JWT_SECRET'];
const missing = REQUIRED.filter((name) => !process.env[name]?.trim());
if (missing.length) {
    throw new Error(
        `Missing required environment variable(s): ${missing.join(', ')}. ` +
        'Set them in backend/.env (see backend/.env.example).'
    );
}

// The old built-in fallbacks are public in git history, so they are refused too.
const PUBLIC_PLACEHOLDERS = ['your-secret-api-key', 'super-secret-jwt-key'];
const unsafe = REQUIRED.filter((name) => PUBLIC_PLACEHOLDERS.includes(process.env[name].trim()));
if (unsafe.length) {
    throw new Error(
        `Public placeholder value in: ${unsafe.join(', ')}. ` +
        'Generate a new one with: openssl rand -hex 32'
    );
}

export const config = {
    PORT: process.env.PORT || 3001, // frontend/vite.config.js uses the same default
    MONGO_URI: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/mobsfDB',
    REDIS_URL: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
    MOBSF_URL: process.env.MOBSF_URL || 'http://localhost:8000',
    MOBSF_API_KEY: process.env.MOBSF_API_KEY.trim(),
    JWT_SECRET: process.env.JWT_SECRET,
    MAX_FILE_SIZE: 500 * 1024 * 1024, // 500MB
    UPLOAD_DIR: process.env.UPLOAD_DIR || 'uploads/'
};
