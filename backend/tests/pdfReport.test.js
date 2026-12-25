import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildReportSummary, generateExecutivePDF } from '../services/pdfService.js';

describe('buildReportSummary', () => {
    it('marks Debugging is off as FAIL when app_is_debuggable is present', () => {
        const summary = buildReportSummary({
            manifest_analysis: {
                manifest_findings: [
                    {
                        rule: 'app_is_debuggable',
                        title: 'Debug Enabled',
                        severity: 'high',
                        description: 'App is debuggable.'
                    }
                ]
            }
        });

        const debugItem = summary.checklist.find((c) => c.label === 'No debug build reported');
        expect(debugItem?.status).toBe('FAIL');
    });

    it('marks No high-severity certificate problems as FAIL on high certificate finding', () => {
        const summary = buildReportSummary({
            certificate_analysis: {
                certificate_info: 'v1 signature: True\nX.509 Subject: CN=Android Debug, O=Android',
                certificate_findings: [
                    ['high', 'Application is signed with a debug certificate.', 'Debug certificate']
                ]
            }
        });

        const certItem = summary.checklist.find((c) => c.label === 'No high-severity certificate problems reported');
        expect(certItem?.status).toBe('FAIL');
        expect(summary.signature).toContain('Signed (v1)');
        expect(summary.signature).toContain('CN=Android Debug');
    });

    it('marks checklist items as NOT CHECKED when their sections are missing', () => {
        const summary = buildReportSummary({});

        expect(summary.checklist).toHaveLength(5);
        for (const item of summary.checklist) {
            expect(item.status).toBe('NOT CHECKED');
        }
    });

    it('excludes warnings from highIssues', () => {
        const summary = buildReportSummary({
            manifest_analysis: {
                manifest_findings: [
                    { rule: 'warn_rule', title: 'Warning Only', severity: 'warning', description: 'Warn' },
                    { rule: 'high_rule', title: 'High Only', severity: 'high', description: 'High' }
                ]
            }
        });

        expect(summary.highIssues).toHaveLength(1);
        expect(summary.highIssues[0].title).toBe('High Only');
        expect(summary.highTotal).toBe(1);
        expect(summary.warningTotal).toBe(1);
    });

    it('counts all 4 high-severity code findings', () => {
        const summary = buildReportSummary({
            code_analysis: {
                findings: {
                    f1: { files: { 'A.java': '1' }, metadata: { severity: 'high', description: 'D1' } },
                    f2: { files: { 'B.java': '2' }, metadata: { severity: 'high', description: 'D2' } },
                    f3: { files: { 'C.java': '3' }, metadata: { severity: 'high', description: 'D3' } },
                    f4: { files: { 'D.java': '4' }, metadata: { severity: 'high', description: 'D4' } },
                    f5: { files: { 'E.java': '5' }, metadata: { severity: 'warning', description: 'D5' } }
                }
            }
        });

        expect(summary.codeFindings).toHaveLength(4);
        const codeItem = summary.checklist.find((c) => c.label === 'No high-severity code findings reported');
        expect(codeItem?.status).toBe('FAIL');
    });

    it('never includes secret values in JSON.stringify(summary)', () => {
        const secretValue = 'SUPER_SECRET_API_KEY_DO_NOT_LEAK_98765';
        const summary = buildReportSummary({
            secrets: [secretValue]
        });

        expect(summary.secretsCount).toBe(1);
        expect(JSON.stringify(summary)).not.toContain(secretValue);
    });

    it('does not throw on null input', () => {
        expect(() => buildReportSummary(null)).not.toThrow();
        const summary = buildReportSummary(null);
        expect(summary.highIssues).toEqual([]);
        expect(summary.signature).toBe('Not available');
    });

    it('uses null counts for missing sections and 0 for empty present sections', () => {
        const missing = buildReportSummary({});
        expect(missing.trackersCount).toBeNull();
        expect(missing.dangerousTotal).toBeNull();
        expect(missing.highTotal).toBeNull();
        expect(missing.codeFindingsTotal).toBeNull();
        expect(missing.secretsCount).toBeNull();

        const emptyPresent = buildReportSummary({
            appsec: { high: [] },
            permissions: {},
            code_analysis: { findings: {} },
            secrets: [],
            trackers: { detected_trackers: 0 }
        });
        expect(emptyPresent.trackersCount).toBe(0);
        expect(emptyPresent.dangerousTotal).toBe(0);
        expect(emptyPresent.highTotal).toBe(0);
        expect(emptyPresent.codeFindingsTotal).toBe(0);
        expect(emptyPresent.secretsCount).toBe(0);
    });
});

describe('generateExecutivePDF', () => {
    it('generates a PDF with 2 pages or fewer for a small report', async () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mobsec-pdf-'));
        const outputPath = path.join(tmpDir, 'report.pdf');

        const scanReport = {
            securityScore: 72,
            rawOutput: {
                app_name: 'DemoApp',
                package_name: 'com.example.demo',
                size: '4.2MB',
                target_sdk: '34',
                appsec: {
                    high: [
                        { title: 'Debuggable App', description: 'App is debuggable.', section: 'manifest' }
                    ],
                    warning: [
                        { title: 'Backup Allowed', description: 'allowBackup is true.', section: 'manifest' }
                    ]
                },
                manifest_analysis: {
                    manifest_findings: [
                        {
                            rule: 'app_is_debuggable',
                            title: 'Debug Enabled',
                            severity: 'high',
                            description: 'android:debuggable="true"'
                        }
                    ]
                },
                network_security: {
                    network_findings: []
                },
                certificate_analysis: {
                    certificate_info: 'v1 signature: True\nv2 signature: True\nX.509 Subject: CN=Demo Cert, O=Example',
                    certificate_findings: []
                },
                code_analysis: {
                    findings: {}
                },
                secrets: [],
                trackers: { detected_trackers: 0 }
            }
        };

        const riskProfile = {
            category: 'Medium Risk',
            msg: 'Review the reported high-severity findings.'
        };

        try {
            await generateExecutivePDF(scanReport, riskProfile, outputPath);
            const pdfContent = fs.readFileSync(outputPath, 'latin1');
            const pageMatches = pdfContent.match(/\/Type \/Page\b/g) || [];
            expect(pageMatches.length).toBeGreaterThanOrEqual(1);
            expect(pageMatches.length).toBeLessThanOrEqual(2);
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });
});
