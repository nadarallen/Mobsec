import path from 'path';
import fs from 'fs';
import { config } from '../config/env.js';
import Scan from '../models/Scan.js';
import { scanQueue } from '../queues/scanQueue.js';
import { validateAPKMagicBytes, cleanupFile } from '../utils/fileHelpers.js';
import { calculateAI_RiskScore } from '../services/mobsfService.js';
import { logger } from '../utils/logger.js';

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

    // Strict Magic Byte Validation
    if (!validateAPKMagicBytes(filePath)) {
        cleanupFile(filePath);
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
            const addPromise = scanQueue.add('analyzeAPK', {
                scanId: scan._id,
                filePath: filePath,
                userId: req.user._id
            });
            addPromise.catch(() => {});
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
                errorMessage: 'Analysis failed. Please try again.'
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
        const scans = await Scan.find({ user: req.user._id }).sort({ createdAt: -1 });
        res.status(200).json(scans);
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
        const scan = await Scan.findById(req.params.id);

        if (!scan) {
            return res.status(404).json({ error: 'Scan not found' });
        }

        // Verify ownership
        if (scan.user.toString() !== req.user._id.toString()) {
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

        res.status(200).json({
            ...scan.toObject(),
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
        const scan = await Scan.findById(req.params.id);

        if (!scan) {
            return res.status(404).json({ error: 'Scan not found' });
        }

        if (scan.user.toString() !== req.user._id.toString()) {
            return res.status(404).json({ error: 'Scan not found' });
        }

        if (scan.status !== 'completed' || !scan.mobsfReportUrl) {
            return res.status(400).json({ error: 'Report is not ready yet.' });
        }

        const pdfPath = path.resolve(config.UPLOAD_DIR, scan.mobsfReportUrl);

        if (!fs.existsSync(pdfPath)) {
            return res.status(404).json({ error: 'PDF file not found on server.' });
        }

        res.download(pdfPath, `SecurityReport_${scan.fileName}.pdf`);
    } catch (error) {
        next(error);
    }
};
