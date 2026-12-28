import { Worker } from 'bullmq';
import IORedis from 'ioredis';
import mongoose from 'mongoose';
import { config } from './config/env.js';
import { connectDB } from './config/db.js';
import Scan from './models/Scan.js';
import { processScanJob, isFinalJobFailure } from './services/scanProcessor.js';
import { cleanupFile } from './utils/fileHelpers.js';
import { SCAN_ERROR_MESSAGES } from './utils/errorMessages.js';
import { logger } from './utils/logger.js';

await connectDB();

const connection = new IORedis(config.REDIS_URL, {
    maxRetriesPerRequest: null,
});

const worker = new Worker('scanQueue', processScanJob, {
    connection,
    concurrency: 2,
});

worker.on('completed', (job) => {
    logger.info(`Job ${job.id} completed successfully`);
});

worker.on('failed', async (job, err) => {
    logger.error(`Job ${job?.id ?? 'unknown'} failed: ${err?.message ?? 'Unknown error'}`);

    if (!job?.data) return;

    if (isFinalJobFailure(job, err)) {
        try {
            const { scanId, filePath } = job.data;
            if (scanId) {
                const scan = await Scan.findById(scanId);
                if (scan && scan.status !== 'completed' && scan.status !== 'failed') {
                    await Scan.findByIdAndUpdate(scanId, {
                        status: 'failed',
                        errorMessage: SCAN_ERROR_MESSAGES.GENERIC,
                    });
                }
            }
            if (filePath) {
                await cleanupFile(filePath);
            }
        } catch (cleanupErr) {
            logger.error(`Failed to clean up job ${job.id}: ${cleanupErr.message}`);
        }
    }
});

let shuttingDown = false;
const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`Worker received ${signal}, shutting down...`);
    try {
        await worker.close();
        await connection.quit();
        await mongoose.connection.close();
        process.exit(0);
    } catch (error) {
        logger.error(`Error during worker shutdown: ${error.message}`);
        process.exit(1);
    }
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
