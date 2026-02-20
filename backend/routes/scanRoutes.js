import express from 'express';
import { uploadAndScan, getScanStatus, getUserScans } from '../controllers/scanController.js';
import { upload } from '../middlewares/uploadMiddleware.js';
import { protect } from '../middlewares/authMiddleware.js';

const router = express.Router();

// Apply auth middleware to all scan routes
router.use(protect);

// Upload and enqueue
router.post('/upload', upload.single('file'), uploadAndScan);

// Get User History
router.get('/', getUserScans);

// Get specific scan by ID (Polling URL)
router.get('/:id', getScanStatus);

export default router;
