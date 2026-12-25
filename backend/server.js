import { config } from './config/env.js';
import { connectDB } from './config/db.js';
import { logger } from './utils/logger.js';
import app from './app.js';

await connectDB();

app.listen(config.PORT, '0.0.0.0', () => {
    logger.info(`Server running in ${config.NODE_ENV} mode on port ${config.PORT}`);
});
