import mongoose from 'mongoose';

const ScanSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    fileName: {
        type: String,
        required: true
    },
    fileHash: { // MobSF Hash
        type: String,
        index: true
    },
    status: {
        type: String,
        enum: ['pending', 'uploading', 'scanning', 'completed', 'failed'],
        default: 'pending'
    },
    securityScore: {
        type: Number
    },
    mobsfReportUrl: {
        type: String // We will store the path to the JSON/PDF
    },
    criticalVulnerabilities: {
        type: Number,
        default: 0
    },
    exposedSecrets: {
        type: Number,
        default: 0
    },
    severityCounts: {
        high: { type: Number },
        warning: { type: Number },
        info: { type: Number },
        secure: { type: Number }
    },
    owaspCounts: {
        type: Object
    },
    errorMessage: {
        type: String
    }
}, { timestamps: true });

export default mongoose.model('Scan', ScanSchema);
