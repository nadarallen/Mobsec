import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    JWT_SECRET: z
        .string('JWT_SECRET is required')
        .min(32, 'JWT_SECRET must be at least 32 characters'),
    MOBSF_URL: z.string().url('MOBSF_URL must be a valid URL').default('http://localhost:8000'),
    MOBSF_API_KEY: z.string('MOBSF_API_KEY is required').trim().min(1, 'MOBSF_API_KEY is required'),
    MONGO_URI: z.string('MONGO_URI is required').trim().min(1, 'MONGO_URI is required'),
    REDIS_URL: z.string('REDIS_URL is required').trim().min(1, 'REDIS_URL is required'),
    CORS_ORIGINS: z
        .string('CORS_ORIGINS is required')
        .min(1, 'CORS_ORIGINS is required')
        .transform((val) => val.split(',').map((s) => s.trim()).filter(Boolean))
        .refine((arr) => arr.length > 0, 'CORS_ORIGINS must contain at least one origin')
        .refine((arr) => !arr.includes('*'), 'CORS_ORIGINS must list explicit origins, not *'),
    MAX_FILE_SIZE: z.coerce.number().int().positive().default(500 * 1024 * 1024),
    UPLOAD_DIR: z.string().trim().min(1).default('uploads/')
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
    const details = parsed.error.issues
        .map((issue) => `  - ${issue.path.join('.') || 'env'}: ${issue.message}`)
        .join('\n');
    console.error(`Invalid environment configuration:\n${details}`);
    process.exit(1);
}

export const config = Object.freeze(parsed.data);
