import { cleanupFile } from '../utils/fileHelpers.js';

export const errorHandler = (err, req, res, next) => {
    console.error(`[Error] ${err.message}`);

    // If multer throws file limit error
    if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: 'File size too large. Maximum 100MB allowed.' });
    }

    // Clean up if error occurred during/after upload but before regular cleanup
    if (req.file && req.file.path) {
        cleanupFile(req.file.path);
    }

    const statusCode = err.status || 500;
    res.status(statusCode).json({
        error: err.message || 'Internal Server Error'
    });
};
