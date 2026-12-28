import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { config } from '../config/env.js';

const producerConnection = new IORedis(config.REDIS_URL, {
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
});

export const scanQueue = new Queue('scanQueue', { connection: producerConnection });
