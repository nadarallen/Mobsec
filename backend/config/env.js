import dotenv from 'dotenv';
dotenv.config();

export const config = {
    PORT: process.env.PORT || 3000,
    MOBSF_URL: process.env.MOBSF_URL || 'http://localhost:8000',
    MOBSF_API_KEY: process.env.MOBSF_API_KEY || 'your-secret-api-key',
    MAX_FILE_SIZE: 100 * 1024 * 1024, // 100MB
    UPLOAD_DIR: process.env.UPLOAD_DIR || 'uploads/'
};
