import { config } from '../config/env.js';
import Scan from '../models/Scan.js';
import { scanQueue } from '../queues/scanQueue.js';
import {
    validateAPK,
    cleanupFile,
    resolveSafeUploadPath,
    sanitizeDownloadFilename
} from '../utils/fileHelpers.js';
import { calculateAI_RiskScore } from '../services/mobsfService.js';
import { logger } from '../utils/logger.js';
import { SCAN_ERROR_MESSAGES, sanitizeScanErrorMessage } from '../utils/errorMessages.js';

export const QUEUE_ENQUEUE_TIMEOUT_MS = 5000;

/**
 * @desc    Upload APK and Enqueue Scan
 * @route   POST /api/scans/upload
 * @access  Private
 */
export const uploadAndScan = async (req, res, next) => {
    if (!req.file) {
        return res.status(400).json({ error: 'Please upload an APK file' });
    }

    const filePath = req.file.path;

    // Strict APK Validation (magic bytes + root AndroidManifest.xml)
    if (!(await validateAPK(filePath))) {
        await cleanupFile(filePath);
        return res.status(400).json({ error: 'This file is not a valid APK.' });
    }

    try {
        // Create pending Scan Document
        const scan = await Scan.create({
            user: req.user._id,
            fileName: req.file.originalname,
            status: 'pending'
        });

        // Enqueue Job for BullMQ Task
        let timeoutId;
        try {
            const addPromise = scanQueue.add(
                'analyzeAPK',
                {
                    scanId: scan._id.toString(),
                    filePath: filePath,
                    userId: req.user._id.toString()
                },
                {
                    jobId: scan._id.toString(),
                    attempts: 3,
                    backoff: { type: 'exponential', delay: 5000 },
                    removeOnComplete: true,
                    removeOnFail: { count: 100 }
                }
            );
            Promise.resolve(addPromise).catch(() => {});
            const timeoutPromise = new Promise((_, reject) => {
                timeoutId = setTimeout(
                    () => reject(new Error('Queue enqueue timed out')),
                    QUEUE_ENQUEUE_TIMEOUT_MS
                );
            });
            await Promise.race([addPromise, timeoutPromise]);
        } catch (queueError) {
            logger.error(`Failed to enqueue scan ${scan._id}: ${queueError.message}`);
            await Scan.findByIdAndUpdate(scan._id, {
                status: 'failed',
                errorMessage: SCAN_ERROR_MESSAGES.GENERIC
            });
            cleanupFile(filePath);
            return res.status(503).json({ error: 'Scan queue is unavailable. Try again later.' });
        } finally {
            clearTimeout(timeoutId);
        }

        logger.info(`Scan job queued successfully for file: ${req.file.originalname}`);

        res.status(202).json({
            message: 'File uploaded successfully and scan queued',
            scanId: scan._id,
            status: 'pending'
        });
    } catch (error) {
        cleanupFile(filePath);
        next(error);
    }
};

/**
 * @desc    Get All Scans for Authenticated User
 * @route   GET /api/scans
 * @access  Private
 */
export const getUserScans = async (req, res, next) => {
    try {
        const scans = await Scan.find({ user: req.user._id })
            .select('-fileHash -mobsfReportUrl')
            .sort({ createdAt: -1 });
        const sanitized = scans.map((s) => {
            const obj = s.toObject();
            if (obj.errorMessage) {
                obj.errorMessage = sanitizeScanErrorMessage(obj.errorMessage);
            }
            return obj;
        });
        res.status(200).json(sanitized);
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Get Specific Scan Status/Results
 * @route   GET /api/scans/:id
 * @access  Private
 */
export const getScanStatus = async (req, res, next) => {
    try {
        const scan = await Scan.findOne({ _id: req.params.id, user: req.user._id });

        if (!scan) {
            return res.status(404).json({ error: 'Scan not found' });
        }

        // Apply Custom Risk Scoring if completed
        let riskAssessment = null;
        if (
            scan.status === 'completed' &&
            scan.securityScore !== null &&
            scan.securityScore !== undefined
        ) {
            riskAssessment = calculateAI_RiskScore(scan.securityScore);
        }

        const scanObj = scan.toObject();
        delete scanObj.fileHash;
        delete scanObj.mobsfReportUrl;
        if (scanObj.errorMessage) {
            scanObj.errorMessage = sanitizeScanErrorMessage(scanObj.errorMessage);
        }

        res.status(200).json({
            ...scanObj,
            riskAssessment
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Download PDF Report
 * @route   GET /api/scans/:id/download
 * @access  Private
 */
export const downloadReport = async (req, res, next) => {
    try {
        const scan = await Scan.findOne({ _id: req.params.id, user: req.user._id });

        if (!scan) {
            return res.status(404).json({ error: 'Scan not found' });
        }

        if (scan.status !== 'completed' || !scan.mobsfReportUrl) {
            return res.status(400).json({ error: 'Report is not ready yet.' });
        }

        const pdfPath = await resolveSafeUploadPath(config.UPLOAD_DIR, scan.mobsfReportUrl);

        if (!pdfPath) {
            return res.status(404).json({ error: 'PDF file not found on server.' });
        }

        const safeName = sanitizeDownloadFilename(scan.fileName);
        res.download(pdfPath, `SecurityReport_${safeName}.pdf`);
    } catch (error) {
        next(error);
    }
};
