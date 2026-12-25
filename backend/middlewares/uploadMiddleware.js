import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { config } from '../config/env.js';

// Ensure upload directory exists
if (!fs.existsSync(config.UPLOAD_DIR)) {
    fs.mkdirSync(config.UPLOAD_DIR, { recursive: true });
}

// Storage Settings
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, config.UPLOAD_DIR);
    },
    filename: (req, file, cb) => {
        // Secure naming
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, file.fieldname + '-' + uniqueSuffix + ext);
    }
});

// File validation filter
export const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mime = file.mimetype;

    // Validate both extension AND mime type at the middleware level
    // (Magic byte validation happens inside the service layer)
    // Validate extension first.
    if (ext !== '.apk') {
        const error = new Error('Only Android (.apk) files are allowed.');
        error.status = 400;
        error.expose = true;
        return cb(error, false);
    }

    // Allow standard application types browsers associate with APKs/ZIPs
    if (mime !== 'application/vnd.android.package-archive' &&
        mime !== 'application/octet-stream' &&
        mime !== 'application/x-zip-archive' &&
        mime !== 'application/zip') {
        const error = new Error('Invalid file type detected.');
        error.status = 400;
        error.expose = true;
        return cb(error, false);
    }

    cb(null, true);
};

export const upload = multer({
    storage: storage,
    defParamCharset: 'utf8',
    limits: {
        fileSize: config.MAX_FILE_SIZE, // 500 MB max size
        files: 1,
        fields: 0
    },
    fileFilter: fileFilter
});
