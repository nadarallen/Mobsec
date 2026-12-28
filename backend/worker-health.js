import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { config } from './config/env.js';

const timer = setTimeout(() => process.exit(1), 5000);
timer.unref();

const connection = new IORedis(config.REDIS_URL, {
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    connectTimeout: 3000,
});

const queue = new Queue('scanQueue', { connection });

try {
    const workers = await queue.getWorkers();
    process.exitCode = Array.isArray(workers) && workers.length > 0 ? 0 : 1;
} catch {
    process.exitCode = 1;
} finally {
    await queue.close().catch(() => {});
    await connection.quit().catch(() => {});
}
