import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseReport, calculateAI_RiskScore } from '../services/mobsfService.js';
import { generateExecutivePDF } from '../services/pdfService.js';

const mobsfFixture = {
    app_name: 'DemoApp',
    package_name: 'com.example.demo',
    size: '4.2MB',
    target_sdk: '34',
    appsec: {
        security_score: 48,
        high: [
            { title: 'Debuggable App', description: 'App is debuggable.', section: 'manifest' },
            { title: 'Weak Crypto', description: 'AES/ECB used.', section: 'code' }
        ],
        warning: [
            { title: 'Backup Allowed', description: 'allowBackup is true.', section: 'manifest' }
        ],
        info: [
            { title: 'Launcher Activity', description: 'Main activity.', section: 'manifest' }
        ],
        secure: [
            { title: 'Network Security', description: 'TLS enforced.', section: 'network' },
            { title: 'Signed APK', description: 'Valid v2 signature.', section: 'certificate' }
        ],
        hotspot: [],
        trackers: 1,
        total_trackers: 432
    },
    code_analysis: {
        findings: {
            android_aes_ecb: {
                files: { 'MainActivity.java': '10' },
                metadata: {
                    severity: 'high',
                    description: 'AES with ECB mode is insecure.',
                    'owasp-mobile': 'M5: Insufficient Cryptography'
                }
            },
            android_logging: {
                files: { 'Utils.java': '22' },
                metadata: {
                    severity: 'warning',
                    description: 'Sensitive data logged.',
                    'owasp-mobile': 'M2: Insecure Data Storage'
                }
            },
            android_info_rule: {
                files: { 'Helper.java': '5' },
                metadata: {
                    severity: 'info',
                    description: 'Informational finding.',
                    'owasp-mobile': 'M1: Improper Platform Usage'
                }
            },
            android_no_owasp: {
                files: { 'Other.java': '1' },
                metadata: {
                    severity: 'high',
                    description: 'Missing owasp tag.',
                    'owasp-mobile': ''
                }
            }
        },
        summary: { high: 2, warning: 1, info: 1, secure: 0, suppressed: 0 }
    },
    manifest_analysis: {
        manifest_findings: [
            {
                rule: 'app_is_debuggable',
                title: 'Debug Enabled',
                severity: 'high',
                description: 'android:debuggable="true"',
                name: 'Debug Enabled',
                component: ['application']
            }
        ],
        manifest_summary: { high: 1, warning: 0, info: 0, suppressed: 0 }
    },
    trackers: {
        detected_trackers: 1,
        total_trackers: 432,
        trackers: [{ name: 'ExampleTracker' }]
    },
    secrets: ['AIzaSyDummyKeyValueForFixtureTest12345'],
    certificate_analysis: {
        certificate_info: 'Signed with production certificate'
    }
};

describe('parseReport', () => {
    it('extracts metrics from MobSF v4.7.1 report_json shape', () => {
        const result = parseReport(mobsfFixture);

        expect(result.securityScore).toBe(48);
        expect(result.severityCounts).toEqual({
            high: 2,
            warning: 1,
            info: 1,
            secure: 2
        });
        expect(result.criticalVulnerabilities).toBe(2);
        expect(result.exposedSecrets).toBe(1);
        expect(result.owaspCounts).toEqual({
            M1: 0,
            M2: 1,
            M3: 0,
            M4: 0,
            M5: 1,
            M6: 0,
            M7: 0,
            M8: 0,
            M9: 0,
            M10: 0
        });
    });

    it('returns null securityScore and zeroed counts when sections are missing or malformed', () => {
        const result = parseReport({
            appsec: { security_score: 'bad', high: 'not-an-array' },
            code_analysis: null,
            secrets: 'not-an-array'
        });

        expect(result.securityScore).toBeNull();
        expect(result.severityCounts).toEqual({ high: 0, warning: 0, info: 0, secure: 0 });
        expect(result.criticalVulnerabilities).toBe(0);
        expect(result.exposedSecrets).toBe(0);
        expect(result.owaspCounts.M5).toBe(0);
    });

    it('preserves a real 0 securityScore', () => {
        const result = parseReport({ appsec: { security_score: 0 } });
        expect(result.securityScore).toBe(0);
    });
});

describe('calculateAI_RiskScore', () => {
    it('returns Not rated when score is null', () => {
        expect(calculateAI_RiskScore(null)).toEqual({
            category: 'Not rated',
            msg: 'MobSF did not return a score.'
        });
    });

    it('maps numeric scores to risk categories', () => {
        expect(calculateAI_RiskScore(80).category).toBe('Low Risk');
        expect(calculateAI_RiskScore(50).category).toBe('Medium Risk');
        expect(calculateAI_RiskScore(49).category).toBe('High Risk');
    });
});

describe('generateExecutivePDF', () => {
    it('generates a PDF from the v4.7.1 fixture and handles null score', async () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mobsec-pdf-'));
        const outPath = path.join(tmpDir, 'report.pdf');
        const outNullPath = path.join(tmpDir, 'report-null.pdf');

        try {
            const parsed = parseReport(mobsfFixture);
            await generateExecutivePDF(
                { ...parsed, rawOutput: mobsfFixture },
                calculateAI_RiskScore(parsed.securityScore),
                outPath
            );
            expect(fs.statSync(outPath).size).toBeGreaterThan(500);

            await generateExecutivePDF(
                { securityScore: null, rawOutput: {} },
                calculateAI_RiskScore(null),
                outNullPath
            );
            expect(fs.statSync(outNullPath).size).toBeGreaterThan(500);
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });
});
