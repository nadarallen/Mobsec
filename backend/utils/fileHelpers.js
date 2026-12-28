import fsPromises from 'node:fs/promises';
import path from 'node:path';
import { logger } from './logger.js';

const ZIP_LOCAL_HEADER_SIG = 0x04034b50; // PK\x03\x04
const ZIP_EOCD_SIG = 0x06054b50; // PK\x05\x06
const ZIP_CD_HEADER_SIG = 0x02014b50; // PK\x01\x02
const EOCD_MIN_SIZE = 22;
const MAX_EOCD_SEARCH = 65535 + EOCD_MIN_SIZE;
const MAX_CD_SIZE = 32 * 1024 * 1024;
const MAX_ENTRIES = 200_000;

/**
 * Verifies that a file starts with PK\x03\x04 and contains a root-level
 * AndroidManifest.xml entry in its ZIP central directory.
 */
export const validateAPK = async (filePath) => {
    let handle;
    try {
        handle = await fsPromises.open(filePath, 'r');
        const { size: fileSize } = await handle.stat();
        if (fileSize < EOCD_MIN_SIZE) return false;

        const magic = Buffer.allocUnsafe(4);
        const { bytesRead: magicRead } = await handle.read(magic, 0, 4, 0);
        if (magicRead < 4 || magic.readUInt32LE(0) !== ZIP_LOCAL_HEADER_SIG) {
            return false;
        }

        const tailSize = Math.min(fileSize, MAX_EOCD_SEARCH);
        const tailBuf = Buffer.allocUnsafe(tailSize);
        const { bytesRead: tailRead } = await handle.read(tailBuf, 0, tailSize, fileSize - tailSize);
        if (tailRead < EOCD_MIN_SIZE) return false;

        let eocdOffset = -1;
        for (let i = tailRead - EOCD_MIN_SIZE; i >= 0; i--) {
            if (tailBuf.readUInt32LE(i) === ZIP_EOCD_SIG) {
                const commentLen = tailBuf.readUInt16LE(i + 20);
                if (i + EOCD_MIN_SIZE + commentLen === tailRead) {
                    eocdOffset = i;
                    break;
                }
            }
        }
        if (eocdOffset === -1) return false;

        const diskNum = tailBuf.readUInt16LE(eocdOffset + 4);
        const cdStartDisk = tailBuf.readUInt16LE(eocdOffset + 6);
        const entriesOnDisk = tailBuf.readUInt16LE(eocdOffset + 8);
        const totalEntries = tailBuf.readUInt16LE(eocdOffset + 10);
        const cdSize = tailBuf.readUInt32LE(eocdOffset + 12);
        const cdOffset = tailBuf.readUInt32LE(eocdOffset + 16);

        // Refuse multi-disk and ZIP64 archives
        if (diskNum !== 0 || cdStartDisk !== 0 || entriesOnDisk !== totalEntries) return false;
        if (totalEntries === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) return false;
        if (totalEntries === 0 || totalEntries > MAX_ENTRIES) return false;
        if (cdSize === 0 || cdSize > MAX_CD_SIZE) return false;
        if (cdOffset + cdSize > fileSize) return false;

        const cdBuf = Buffer.allocUnsafe(cdSize);
        const { bytesRead: cdRead } = await handle.read(cdBuf, 0, cdSize, cdOffset);
        if (cdRead < cdSize) return false;

        let pos = 0;
        for (let i = 0; i < totalEntries; i++) {
            if (pos + 46 > cdSize || cdBuf.readUInt32LE(pos) !== ZIP_CD_HEADER_SIG) {
                return false;
            }
            const nameLen = cdBuf.readUInt16LE(pos + 28);
            const extraLen = cdBuf.readUInt16LE(pos + 30);
            const commentLen = cdBuf.readUInt16LE(pos + 32);
            const nextPos = pos + 46 + nameLen + extraLen + commentLen;
            if (nextPos > cdSize) return false;

            const name = cdBuf.toString('utf8', pos + 46, pos + 46 + nameLen);
            if (name === 'AndroidManifest.xml') return true;
            pos = nextPos;
        }
        return false;
    } catch (error) {
        logger.error(`Error validating APK: ${error.message}`);
        return false;
    } finally {
        await handle?.close();
    }
};

/**
 * Resolves a stored filename inside uploadDir, rejecting traversal,
 * absolute paths, sibling-prefix escapes, symlinks out, and non-regular files.
 */
export const resolveSafeUploadPath = async (uploadDir, storedName) => {
    if (!storedName || typeof storedName !== 'string' || path.isAbsolute(storedName)) {
        return null;
    }
    const baseDir = path.resolve(uploadDir);
    const candidate = path.resolve(baseDir, storedName);
    if (!candidate.startsWith(baseDir + path.sep)) {
        return null;
    }
    try {
        const [realBase, realCandidate] = await Promise.all([
            fsPromises.realpath(baseDir),
            fsPromises.realpath(candidate)
        ]);
        if (!realCandidate.startsWith(realBase + path.sep)) {
            return null;
        }
        const stat = await fsPromises.stat(realCandidate);
        return stat.isFile() ? realCandidate : null;
    } catch {
        return null;
    }
};

/**
 * Strips control characters, quotes, and path separators from a filename
 * before offering it in Content-Disposition.
 */
export const sanitizeDownloadFilename = (fileName) => {
    const cleaned = String(fileName || 'report')
        .replace(/[\x00-\x1f\x7f"'/\\]/g, '')
        .slice(0, 100)
        .trim();
    return cleaned || 'report';
};

/**
 * Automates async cleanup of temporary files.
 */
export const cleanupFile = async (filePath) => {
    if (!filePath) return;
    try {
        await fsPromises.unlink(filePath);
        logger.info(`Cleaned up temporary file: ${filePath}`);
    } catch (err) {
        if (err.code !== 'ENOENT') {
            logger.error(`Failed to cleanup file ${filePath}: ${err.message}`);
        }
    }
};
