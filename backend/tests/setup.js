import { vi } from 'vitest';

// Prevent BullMQ / IORedis from opening live Redis sockets when importing app.js in tests
vi.mock('../queues/scanQueue.js', () => ({
    scanQueue: { add: vi.fn() },
    scanQueueEvents: {}
}));
