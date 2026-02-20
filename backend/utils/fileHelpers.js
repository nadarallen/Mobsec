import fs from 'fs';

/**
 * Validates the magic bytes for APK (ZIP format PK..)
 * Ensures that the file is actually an APK and not a malicious file renamed to .apk.
 */
export const validateAPKMagicBytes = (filePath) => {
    try {
        const buffer = Buffer.alloc(4);
        const fd = fs.openSync(filePath, 'r');
        fs.readSync(fd, buffer, 0, 4, 0);
        fs.closeSync(fd);

        const magicHex = buffer.toString('hex').toUpperCase();
        return magicHex === '504B0304';
    } catch (error) {
        console.error('Error validating magic bytes:', error);
        return false;
    }
};

/**
 * Automates cleanup of temporary files.
 */
export const cleanupFile = (filePath) => {
    if (filePath && fs.existsSync(filePath)) {
        fs.unlink(filePath, (err) => {
            if (err) console.error(`Failed to cleanup file ${filePath}:`, err);
            else console.log(`Cleaned up temporary file: ${filePath}`);
        });
    }
};
