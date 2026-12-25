import { config } from './config/env.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';

import { logger } from './utils/logger.js';
import { errorHandler } from './middlewares/errorHandler.js';

import authRoutes from './routes/authRoutes.js';
import scanRoutes from './routes/scanRoutes.js';

const app = express();

if (config.TRUST_PROXY > 0) {
    app.set('trust proxy', config.TRUST_PROXY);
}

// Security Middlewares
app.use(helmet());
app.use(cors({ origin: config.CORS_ORIGINS }));

// Rate Limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    limit: 100, // limit each IP to 100 requests per windowMs
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) =>
        req.path === '/health' ||
        (req.method === 'GET' && (req.path === '/scans' || req.path.startsWith('/scans/'))),
    message: { error: 'Too many requests from this IP, please try again after 15 minutes' }
});
const scanReadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 600,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) => req.method !== 'GET',
    message: { error: 'Too many requests from this IP, please try again after 15 minutes' }
});
app.use('/api', limiter);
app.use('/api/scans', scanReadLimiter);

// Body parser
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// HTTP Request Logger
if (config.NODE_ENV !== 'test') {
    app.use(morgan('combined', { stream: { write: message => logger.info(message.trim()) } }));
}

// Mount Routes
app.use('/api/auth', authRoutes);
app.use('/api/scans', scanRoutes);

// Health Check Endpoint
app.get('/api/health', (req, res) => {
    res.status(200).json({ status: 'Platform is running' });
});

// Centralized Error Handling
app.use(errorHandler);

export { app };
export default app;
