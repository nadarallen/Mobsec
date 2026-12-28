import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

// Fail closed: none of these has a built-in fallback, and the process must not start
// without them. Error messages name the variables but never print their values.
const REQUIRED = ['MOBSF_API_KEY', 'JWT_SECRET', 'MONGO_URI', 'REDIS_URL', 'CORS_ORIGINS'];
const SECRETS = ['MOBSF_API_KEY', 'JWT_SECRET'];

// The old built-in fallbacks are public in git history, so they are refused too.
const PUBLIC_PLACEHOLDERS = ['your-secret-api-key', 'super-secret-jwt-key'];

const fail = (message) => {
    console.error(`Invalid environment configuration: ${message}`);
    process.exit(1);
};

const missing = REQUIRED.filter((name) => !process.env[name]?.trim());
if (missing.length) {
    fail(
        `Missing required environment variable(s): ${missing.join(', ')}. ` +
        'Set them in backend/.env (see backend/.env.example).'
    );
}

const unsafe = SECRETS.filter((name) => PUBLIC_PLACEHOLDERS.includes(process.env[name].trim()));
if (unsafe.length) {
    fail(
        `Public placeholder value in: ${unsafe.join(', ')}. ` +
        'Generate a new one with: openssl rand -hex 32'
    );
}

const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('production'),
    // frontend/vite.config.js uses the same default
    PORT: z.coerce.number().int().positive().default(3001),
    JWT_SECRET: z.string().trim().min(32, 'JWT_SECRET must be at least 32 characters'),
    MOBSF_URL: z.string().url('MOBSF_URL must be a valid URL').default('http://localhost:8000'),
    MOBSF_API_KEY: z.string().trim().min(1, 'MOBSF_API_KEY is required'),
    MONGO_URI: z.string().trim().min(1, 'MONGO_URI is required'),
    REDIS_URL: z.string().trim().min(1, 'REDIS_URL is required'),
    CORS_ORIGINS: z
        .string()
        .transform((val) => val.split(',').map((s) => s.trim()).filter(Boolean))
        .refine((arr) => arr.length > 0, 'CORS_ORIGINS must contain at least one origin')
        .refine((arr) => !arr.includes('*'), 'CORS_ORIGINS must list explicit origins, not *'),
    MAX_FILE_SIZE: z.coerce.number().int().positive().default(150 * 1024 * 1024),
    SCAN_JOB_TIMEOUT_MS: z.coerce.number().int().min(1000).max(24 * 60 * 60 * 1000).default(45 * 60 * 1000),
    UPLOAD_DIR: z.string().trim().min(1).default('uploads/'),
    TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0)
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
    const details = parsed.error.issues
        .map((issue) => `  - ${issue.path.join('.') || 'env'}: ${issue.message}`)
        .join('\n');
    fail(`\n${details}`);
}

export const config = Object.freeze(parsed.data);
