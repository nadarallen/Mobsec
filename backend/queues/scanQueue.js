import { Queue, Worker, QueueEvents } from 'bullmq';
import IORedis from 'ioredis';
import { config } from '../config/env.js';
import Scan from '../models/Scan.js';
import { analyzeAPK } from '../services/mobsfService.js';
import { cleanupFile } from '../utils/fileHelpers.js';

const connection = new IORedis(config.REDIS_URL, {
    maxRetriesPerRequest: null,
});

export const scanQueue = new Queue('scanQueue', { connection });
export const scanQueueEvents = new QueueEvents('scanQueue', { connection });

// Initialize Worker
const scanWorker = new Worker('scanQueue', async job => {
    const { scanId, filePath } = job.data;

    try {
        await Scan.findByIdAndUpdate(scanId, { status: 'uploading' });

        // Pass to MobSF Service
        const mobsfResult = await analyzeAPK(filePath);

        await Scan.findByIdAndUpdate(scanId, {
            status: 'completed',
            fileHash: mobsfResult.hash,
            securityScore: mobsfResult.securityScore
        });

    } catch (error) {
        await Scan.findByIdAndUpdate(scanId, {
            status: 'failed',
            errorMessage: error.message
        });
        throw error;
    } finally {
        cleanupFile(filePath); // Cleanup APK after process (success or fail)
    }
}, { connection, concurrency: 2 });

scanWorker.on('completed', job => {
    console.log(`Job ${job.id} completed successfully`);
});

scanWorker.on('failed', (job, err) => {
    console.error(`Job ${job.id} failed with error ${err.message}`);
});
