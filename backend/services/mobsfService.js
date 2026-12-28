import axios from 'axios';
import FormData from 'form-data';
import fs from 'fs';
import { config } from '../config/env.js';
import { logger } from '../utils/logger.js';

export const UPLOAD_TIMEOUT_MS = 10 * 60 * 1000;
export const SCAN_TIMEOUT_MS = 30 * 60 * 1000;
export const REPORT_TIMEOUT_MS = 2 * 60 * 1000;
export const MAX_CONTENT_LENGTH = 100 * 1024 * 1024; // 100 MiB

const HASH_REGEX = /^[a-f0-9]{32}$/i;

const getHeaders = (additionalHeaders = {}) => ({
    'Authorization': config.MOBSF_API_KEY,
    ...additionalHeaders
});

const sanitizeSnippet = (value) => {
    if (value === undefined || value === null) return '';
    let text = typeof value === 'string' ? value : JSON.stringify(value);
    if (config.MOBSF_API_KEY) {
        text = text.replaceAll(config.MOBSF_API_KEY, '[REDACTED]');
    }
    return text.replace(/[\r\n]+/g, ' ').slice(0, 200);
};

/**
 * Uploads APK to MobSF and triggers the full scan.
 * @param {string} filePath - Path to the local APK file
 * @param {object} [options]
 * @param {AbortSignal} [options.signal] - Optional abort signal
 * @param {Function} [options.onScanning] - Optional callback invoked after upload succeeds
 * @returns {object} - MobSF final JSON report
 */
export const analyzeAPK = async (filePath, { signal, onScanning } = {}) => {
    try {
        // Step 1: Upload APK
        logger.info(`Uploading file to MobSF: ${filePath}`);

        const form = new FormData();
        form.append('file', fs.createReadStream(filePath));

        const uploadResponse = await axios.post(`${config.MOBSF_URL}/api/v1/upload`, form, {
            headers: getHeaders(form.getHeaders()),
            maxBodyLength: Infinity,
            maxContentLength: MAX_CONTENT_LENGTH,
            maxRedirects: 0,
            timeout: UPLOAD_TIMEOUT_MS,
            signal,
        });

        const { hash, scan_type, file_name } = uploadResponse.data || {};
        if (typeof hash !== 'string' || !HASH_REGEX.test(hash)) {
            const err = new Error('MobSF returned an invalid file hash');
            err.unrecoverable = true;
            throw err;
        }
        logger.info(`Upload Success. Hash: ${hash}`);

        if (typeof onScanning === 'function') {
            await onScanning();
        }

        // Step 2: Trigger Scan (Blocking Call)
        logger.info(`Triggering Scan for hash: ${hash}. This will take some time...`);

        const scanData = new URLSearchParams();
        scanData.append('hash', hash);
        scanData.append('scan_type', scan_type);
        scanData.append('file_name', file_name);

        await axios.post(`${config.MOBSF_URL}/api/v1/scan`, scanData.toString(), {
            headers: getHeaders({ 'Content-Type': 'application/x-www-form-urlencoded' }),
            maxContentLength: MAX_CONTENT_LENGTH,
            maxRedirects: 0,
            timeout: SCAN_TIMEOUT_MS,
            signal,
        });

        logger.info(`Scan Completed. Fetching JSON report for hash: ${hash}`);

        // Step 3: Fetch Report
        const reportData = new URLSearchParams();
        reportData.append('hash', hash);

        const reportResponse = await axios.post(`${config.MOBSF_URL}/api/v1/report_json`, reportData.toString(), {
            headers: getHeaders({ 'Content-Type': 'application/x-www-form-urlencoded' }),
            maxContentLength: MAX_CONTENT_LENGTH,
            maxRedirects: 0,
            timeout: REPORT_TIMEOUT_MS,
            signal,
        });

        const parsed = parseReport(reportResponse.data);

        return {
            hash: hash,
            ...parsed,
            reportId: hash,
            rawOutput: reportResponse.data
        };

    } catch (error) {
        const status = error.response?.status;
        const code = error.code || 'UNKNOWN';
        const detail = error.response
            ? sanitizeSnippet(error.response.data?.message ?? error.response.data)
            : sanitizeSnippet(error.message);

        logger.error(
            `MobSF Integration Error: status=${status ?? 'none'} code=${code} detail=${detail}`
        );

        const cleanError = new Error(
            status ? `MobSF request failed with status ${status}` : `MobSF request failed (${code})`
        );
        if (status !== undefined) {
            cleanError.statusCode = status;
            if (status >= 400 && status < 500 && status !== 408 && status !== 429) {
                cleanError.unrecoverable = true;
            }
        }
        if (error.unrecoverable) {
            cleanError.unrecoverable = true;
        }
        if (error.code) {
            cleanError.code = error.code;
        }
        throw cleanError;
    }
};

/**
 * Parses a MobSF v4.7.1 report_json payload into normalized dashboard metrics.
 * Tolerates missing or malformed sections.
 * @param {object} report - Raw MobSF JSON report
 * @returns {object}
 */
export const parseReport = (report) => {
    const safeReport = report && typeof report === 'object' ? report : {};
    const appsec = safeReport.appsec && typeof safeReport.appsec === 'object' ? safeReport.appsec : {};

    const rawScore = appsec.security_score;
    const securityScore = typeof rawScore === 'number' && !Number.isNaN(rawScore) ? rawScore : null;

    const severityCounts = {
        high: Array.isArray(appsec.high) ? appsec.high.length : 0,
        warning: Array.isArray(appsec.warning) ? appsec.warning.length : 0,
        info: Array.isArray(appsec.info) ? appsec.info.length : 0,
        secure: Array.isArray(appsec.secure) ? appsec.secure.length : 0,
    };

    const owaspCounts = {
        M1: 0, M2: 0, M3: 0, M4: 0, M5: 0,
        M6: 0, M7: 0, M8: 0, M9: 0, M10: 0,
    };

    const findings = safeReport.code_analysis && typeof safeReport.code_analysis === 'object'
        && safeReport.code_analysis.findings && typeof safeReport.code_analysis.findings === 'object'
        ? safeReport.code_analysis.findings
        : {};

    for (const rule of Object.values(findings)) {
        const meta = rule && typeof rule === 'object' ? rule.metadata : null;
        if (!meta || typeof meta !== 'object') continue;
        if (meta.severity !== 'high' && meta.severity !== 'warning') continue;

        const owasp = typeof meta['owasp-mobile'] === 'string' ? meta['owasp-mobile'].trim() : '';
        const match = owasp.match(/^(M(?:10|[1-9]))(?:\b|:)/i);
        if (match) {
            const key = match[1].toUpperCase();
            if (Object.hasOwn(owaspCounts, key)) {
                owaspCounts[key] += 1;
            }
        }
    }

    return {
        securityScore,
        severityCounts,
        criticalVulnerabilities: severityCounts.high,
        exposedSecrets: Array.isArray(safeReport.secrets) ? safeReport.secrets.length : 0,
        owaspCounts,
    };
};

/**
 * Generates an overall Risk Category based on MobSF Security Score
 */
export const calculateAI_RiskScore = (mobsfScore) => {
    if (mobsfScore === null || mobsfScore === undefined || typeof mobsfScore !== 'number' || Number.isNaN(mobsfScore)) {
        return { category: 'Not rated', msg: 'MobSF did not return a score.' };
    }
    if (mobsfScore >= 80) return { category: 'Low Risk', msg: 'MobSF gave this app a high score. A manual review is still needed.' };
    if (mobsfScore >= 50) return { category: 'Medium Risk', msg: 'MobSF gave this app a medium score. Review the findings before release.' };
    return { category: 'High Risk', msg: 'MobSF gave this app a low score. Fix the high-severity findings before release.' };
};
