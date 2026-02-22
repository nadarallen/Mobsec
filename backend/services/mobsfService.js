import axios from 'axios';
import FormData from 'form-data';
import fs from 'fs';
import { config } from '../config/env.js';
import { logger } from '../utils/logger.js';

const getHeaders = (additionalHeaders = {}) => ({
    'Authorization': config.MOBSF_API_KEY,
    ...additionalHeaders
});

/**
 * Uploads APK to MobSF and triggers the full scan.
 * @param {string} filePath - Path to the local APK file
 * @returns {object} - MobSF final JSON report
 */
export const analyzeAPK = async (filePath) => {
    try {
        // Step 1: Upload APK
        logger.info(`Uploading file to MobSF: ${filePath}`);

        const form = new FormData();
        form.append('file', fs.createReadStream(filePath));

        const uploadResponse = await axios.post(`${config.MOBSF_URL}/api/v1/upload`, form, {
            headers: getHeaders(form.getHeaders()),
            maxBodyLength: Infinity,
            maxContentLength: Infinity
        });

        const { hash, scan_type, file_name } = uploadResponse.data;
        logger.info(`Upload Success. Hash: ${hash}`);

        // Step 2: Trigger Scan (Blocking Call)
        logger.info(`Triggering Scan for hash: ${hash}. This will take some time...`);

        const scanData = new URLSearchParams();
        scanData.append('hash', hash);
        scanData.append('scan_type', scan_type);
        scanData.append('file_name', file_name);

        const scanResponse = await axios.post(`${config.MOBSF_URL}/api/v1/scan`, scanData.toString(), {
            headers: getHeaders({ 'Content-Type': 'application/x-www-form-urlencoded' }),
            timeout: 0 // Do not timeout Axios, wait for MobSF
        });

        logger.info(`Scan Completed. Fetching JSON report for hash: ${hash}`);

        // Step 3: Fetch Report
        const reportData = new URLSearchParams();
        reportData.append('hash', hash);

        const reportResponse = await axios.post(`${config.MOBSF_URL}/api/v1/report_json`, reportData.toString(), {
            headers: getHeaders({ 'Content-Type': 'application/x-www-form-urlencoded' }),
            timeout: 0
        });

        // Calculate KPI Metrics for Dashboard
        const rawData = reportResponse.data;
        let critVulnCount = 0;

        // Tally high severity manifest issues
        let manifestIssues = rawData.manifest_analysis || [];
        if (!Array.isArray(manifestIssues) && typeof manifestIssues === 'object') {
            manifestIssues = Object.values(manifestIssues).flat();
        }
        critVulnCount += manifestIssues.filter(i => i.severity === 'high' || i.severity === 'warning').length;

        // Tally high severity code issues
        const codeIssues = rawData.code_analysis || {};
        Object.keys(codeIssues).forEach(issue => {
            if (codeIssues[issue].metadata && codeIssues[issue].metadata.severity === 'high') {
                critVulnCount++;
            }
        });

        // Tally secrets
        const secretsCount = rawData.secrets ? rawData.secrets.length : 0;

        return {
            hash: hash,
            securityScore: reportResponse.data.security_score || 0,
            criticalVulnerabilities: critVulnCount,
            exposedSecrets: secretsCount,
            reportId: hash,
            rawOutput: reportResponse.data
        };

    } catch (error) {
        logger.error(`MobSF Integration Error: ${error.message}`);
        if (error.response) {
            logger.error(`MobSF Details: ${JSON.stringify(error.response.data)}`);
            throw new Error(`MobSF Error: ${error.response.data.message || error.message}`);
        }
        throw error;
    }
};

/**
 * Generates an overall Risk Category based on MobSF Security Score
 */
export const calculateAI_RiskScore = (mobsfScore) => {
    if (mobsfScore >= 80) return { category: 'Low Risk', msg: 'App is highly secure.' };
    if (mobsfScore >= 50) return { category: 'Medium Risk', msg: 'App has medium level vulnerabilities.' };
    return { category: 'High Risk', msg: 'App is critically vulnerable. Do not deploy.' };
};
