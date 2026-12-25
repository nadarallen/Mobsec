import { cleanupFile } from '../utils/fileHelpers.js';
import { config } from '../config/env.js';
import { logger } from '../utils/logger.js';

const SAFE_CLIENT_MESSAGES = {
    400: 'Bad Request',
    401: 'Unauthorized',
    403: 'Forbidden',
    404: 'Not Found',
    409: 'Conflict',
    413: 'Payload Too Large'
};

export const errorHandler = (err, req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }

    if (req.file?.path) {
        cleanupFile(req.file.path);
    }

    const isDev = (process.env.NODE_ENV || config.NODE_ENV) === 'development';
    logger.error(`[Error] ${err.message}`);

    if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: 'File size too large.' });
    }

    if (
        err.name === 'MulterError' ||
        ['Unexpected end of form', 'Malformed part header', 'Multipart: Boundary not found'].includes(err.message)
    ) {
        return res.status(400).json({ error: 'Invalid upload' });
    }

    if (err.code === 11000) {
        return res.status(409).json({ error: 'Resource already exists' });
    }

    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ error: 'Invalid JSON payload' });
    }

    if (err.name === 'CastError') {
        return res.status(400).json({ error: 'Invalid identifier' });
    }

    if (err.name === 'ValidationError') {
        return res.status(400).json({
            error: isDev ? err.message : 'Validation failed'
        });
    }

    const rawStatus = err.statusCode || err.status;
    const statusCode = Number.isInteger(rawStatus) && rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;

    if (isDev) {
        return res.status(statusCode).json({
            error: err.message || 'Internal Server Error',
            ...(err.stack ? { stack: err.stack } : {})
        });
    }

    const safeMessage =
        statusCode >= 500
            ? 'Internal Server Error'
            : (err.expose ? err.message : SAFE_CLIENT_MESSAGES[statusCode] || 'Request failed');

    return res.status(statusCode).json({ error: safeMessage });
};
