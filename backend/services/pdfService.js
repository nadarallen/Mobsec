import PDFDocument from 'pdfkit';
import fs from 'fs';

const truncate = (text, maxLength) => {
    const str = String(text ?? '');
    return str.length > maxLength ? `${str.substring(0, maxLength)}...` : str;
};

const isPlainObject = (val) => Boolean(val && typeof val === 'object' && !Array.isArray(val));

const extractSignatureSummary = (certInfo) => {
    if (typeof certInfo !== 'string' || !certInfo.trim()) {
        return 'Not available';
    }

    const schemes = [];
    const schemeRegex = /\b(v[1-4])\s+signature:\s*True\b/gi;
    let match;
    while ((match = schemeRegex.exec(certInfo)) !== null) {
        const scheme = match[1].toLowerCase();
        if (!schemes.includes(scheme)) schemes.push(scheme);
    }

    const cnMatch = certInfo.match(/X\.509 Subject:[^\n]*?\bCN=([^,\n]+)/i);
    const cn = cnMatch ? cnMatch[1].trim() : '';

    if (schemes.length > 0 && cn) {
        return `Signed (${schemes.join(', ')}) - CN=${cn}`;
    }
    if (schemes.length > 0) {
        return `Signed (${schemes.join(', ')})`;
    }
    if (cn) {
        return `CN=${cn}`;
    }
    return 'Not available';
};

export const buildReportSummary = (rawData) => {
    const data = isPlainObject(rawData) ? rawData : {};

    const manifestFindings = isPlainObject(data.manifest_analysis) && Array.isArray(data.manifest_analysis.manifest_findings)
        ? data.manifest_analysis.manifest_findings
        : Array.isArray(data.manifest_analysis)
            ? data.manifest_analysis
            : null;

    const appsec = isPlainObject(data.appsec) ? data.appsec : null;
    const appsecHigh = appsec && Array.isArray(appsec.high) ? appsec.high : null;
    const appsecWarning = appsec && Array.isArray(appsec.warning) ? appsec.warning : null;

    let rawHighIssues = [];
    if (appsecHigh && appsecHigh.length > 0) {
        rawHighIssues = appsecHigh;
    } else if (manifestFindings) {
        rawHighIssues = manifestFindings.filter((item) => item && item.severity === 'high');
    }

    const highIssues = rawHighIssues.map((item) => ({
        title: String(item?.title || item?.issue || 'Security Issue'),
        description: String(item?.description || '')
    }));

    const warningTotal = appsecWarning
        ? appsecWarning.length
        : manifestFindings
            ? manifestFindings.filter((item) => item && item.severity === 'warning').length
            : 0;

    const permissionsObj = isPlainObject(data.permissions) ? data.permissions : null;
    const allDangerousPerms = permissionsObj
        ? Object.keys(permissionsObj)
            .map((key) => ({ key, val: permissionsObj[key] }))
            .filter(({ val }) => val && typeof val.status === 'string' && ['dangerous', 'high'].includes(val.status.toLowerCase()))
            .map(({ key, val }) => ({
                name: key.split('.').pop() || key,
                description: String(val.description || val.info || '')
            }))
        : [];

    const codeFindingsObj = isPlainObject(data.code_analysis) && isPlainObject(data.code_analysis.findings)
        ? data.code_analysis.findings
        : null;

    const codeFindings = [];
    if (codeFindingsObj) {
        for (const issueName of Object.keys(codeFindingsObj)) {
            const issueData = codeFindingsObj[issueName];
            if (issueData && isPlainObject(issueData.metadata) && issueData.metadata.severity === 'high') {
                codeFindings.push({
                    name: issueName,
                    description: String(issueData.metadata.description || ''),
                    files: isPlainObject(issueData.files) ? Object.keys(issueData.files).length : 0
                });
            }
        }
    }

    const secretsArr = Array.isArray(data.secrets) ? data.secrets : null;
    const secretsCount = secretsArr ? secretsArr.length : null;

    const trackersCount = isPlainObject(data.trackers) && typeof data.trackers.detected_trackers === 'number'
        ? data.trackers.detected_trackers
        : null;

    const certAnalysis = isPlainObject(data.certificate_analysis) ? data.certificate_analysis : null;
    const signature = extractSignatureSummary(certAnalysis?.certificate_info);

    const networkFindings = isPlainObject(data.network_security) && Array.isArray(data.network_security.network_findings)
        ? data.network_security.network_findings
        : null;

    const debugStatus = !manifestFindings
        ? 'NOT CHECKED'
        : manifestFindings.some((f) => f && (f.rule === 'app_is_debuggable' || /debug enabled/i.test(String(f.title || ''))))
            ? 'FAIL'
            : 'PASS';

    const cleartextFailManifest = manifestFindings
        ? manifestFindings.some(
            (f) =>
                f &&
                (f.severity === 'high' || f.severity === 'warning') &&
                (/clear_?text/i.test(String(f.rule || '')) || /clear_?text/i.test(String(f.title || '')))
        )
        : false;
    const cleartextFailNetwork = networkFindings
        ? networkFindings.some(
            (f) => f && f.severity === 'high' && /cleartext/i.test(String(f.description || ''))
        )
        : false;
    const cleartextStatus = !manifestFindings && !networkFindings
        ? 'NOT CHECKED'
        : cleartextFailManifest || cleartextFailNetwork
            ? 'FAIL'
            : 'PASS';

    const certFindings = certAnalysis && Array.isArray(certAnalysis.certificate_findings)
        ? certAnalysis.certificate_findings
        : null;
    const certStatus = !certFindings
        ? 'NOT CHECKED'
        : certFindings.some((entry) => {
            const sev = Array.isArray(entry) ? entry[0] : entry?.severity;
            return sev === 'high';
        })
            ? 'FAIL'
            : 'PASS';

    const secretsStatus = !secretsArr
        ? 'NOT CHECKED'
        : secretsArr.length > 0
            ? 'FAIL'
            : 'PASS';

    const codeStatus = !codeFindingsObj
        ? 'NOT CHECKED'
        : codeFindings.length > 0
            ? 'FAIL'
            : 'PASS';

    const checklist = [
        { label: 'No debug build reported', status: debugStatus },
        { label: 'No cleartext (HTTP) traffic setting reported', status: cleartextStatus },
        { label: 'No high-severity certificate problems reported', status: certStatus },
        { label: 'No possible secrets reported', status: secretsStatus },
        { label: 'No high-severity code findings reported', status: codeStatus }
    ];

    const highTotal = !appsecHigh && !manifestFindings ? null : highIssues.length;
    const dangerousTotal = permissionsObj ? allDangerousPerms.length : null;
    const codeFindingsTotal = codeFindingsObj ? codeFindings.length : null;

    return {
        highIssues: highIssues.slice(0, 5),
        highTotal,
        warningTotal,
        dangerousPermissions: allDangerousPerms.slice(0, 5),
        dangerousTotal,
        codeFindings,
        codeFindingsTotal,
        secretsCount,
        trackersCount,
        signature,
        checklist
    };
};

const ensureSpace = (doc, needed = 90) => {
    const bottomLimit = doc.page.height - doc.page.margins.bottom;
    if (doc.y + needed > bottomLimit) {
        doc.addPage();
    }
};

export const generateExecutivePDF = (scanReport, riskProfile, outputPath) => {
    return new Promise((resolve, reject) => {
        try {
            const doc = new PDFDocument({ size: 'A4', margin: 50, bufferPages: true });
            const stream = fs.createWriteStream(outputPath);
            doc.pipe(stream);

            // --- HEADER ---
            doc.rect(0, 0, doc.page.width, 90).fill('#0f172a');

            doc.fill('#38bdf8')
                .fontSize(26)
                .font('Helvetica-Bold')
                .text('SECURITY REPORT', 50, 32);

            const rawData = isPlainObject(scanReport?.rawOutput) ? scanReport.rawOutput : {};
            const summary = buildReportSummary(rawData);

            // --- APP METADATA ---
            doc.moveDown(2.5);
            ensureSpace(doc, 90);
            doc.fillColor('#1e293b').fontSize(15).font('Helvetica-Bold').text('1. APPLICATION OVERVIEW');
            doc.moveTo(50, doc.y).lineTo(doc.page.width - 50, doc.y).stroke('#94a3b8');
            doc.moveDown(0.7);

            doc.fillColor('#334155').fontSize(10.5).font('Helvetica');
            doc.font('Helvetica-Bold').text('App Name: ', { continued: true }).font('Helvetica').text(rawData.app_name || 'N/A');
            doc.font('Helvetica-Bold').text('Package: ', { continued: true }).font('Helvetica').text(rawData.package_name || 'N/A');
            doc.font('Helvetica-Bold').text('Size: ', { continued: true }).font('Helvetica').text(rawData.size || 'N/A');
            doc.font('Helvetica-Bold').text('Target SDK: ', { continued: true }).font('Helvetica').text(rawData.target_sdk || 'N/A');
            doc.font('Helvetica-Bold').text('Scan Date: ', { continued: true }).font('Helvetica').text(new Date().toLocaleDateString());

            // --- SUMMARY ---
            doc.moveDown(1.5);
            ensureSpace(doc, 90);
            doc.fillColor('#1e293b').fontSize(15).font('Helvetica-Bold').text('2. SUMMARY');
            doc.moveTo(50, doc.y).lineTo(doc.page.width - 50, doc.y).stroke('#94a3b8');
            doc.moveDown(0.7);

            const hasScore = typeof scanReport?.securityScore === 'number' && !Number.isNaN(scanReport.securityScore);
            let scoreColor = '#64748b';
            if (hasScore) {
                scoreColor = '#10b981';
                if (scanReport.securityScore < 80) scoreColor = '#f59e0b';
                if (scanReport.securityScore < 50) scoreColor = '#ef4444';
            }

            const scoreText = hasScore ? `${scanReport.securityScore}/100` : 'Not available';
            doc.fillColor(scoreColor).fontSize(15).font('Helvetica-Bold').text(`SECURITY SCORE: ${scoreText}`);
            doc.moveDown(0.4);
            doc.fillColor('#334155').fontSize(11).font('Helvetica-Bold').text(`Risk Category: ${riskProfile?.category || 'Unknown'}`);
            doc.fontSize(10.5).font('Helvetica').text(`Analysis: ${riskProfile?.msg || 'Automated static analysis by MobSF. Not a substitute for a manual review.'}`);

            // --- VULNERABILITY METRICS ---
            doc.moveDown(1.5);
            ensureSpace(doc, 90);
            doc.fillColor('#1e293b').fontSize(15).font('Helvetica-Bold').text('3. VULNERABILITY METRICS');
            doc.moveTo(50, doc.y).lineTo(doc.page.width - 50, doc.y).stroke('#94a3b8');
            doc.moveDown(0.7);

            doc.fillColor('#334155').fontSize(10.5).font('Helvetica');
            doc.text(`• Embedded Trackers Detected: ${summary.trackersCount === null ? 'Not available' : summary.trackersCount}`);
            doc.moveDown(0.3);
            doc.text(`• Signature: ${summary.signature}`);
            doc.moveDown(1);

            // --- HIGH SEVERITY ISSUES ---
            ensureSpace(doc, 90);
            doc.fillColor('#ef4444').fontSize(12).font('Helvetica-Bold').text('A. HIGH SEVERITY ISSUES');
            doc.moveDown(0.2);
            doc.fillColor('#334155').fontSize(9.5).font('Helvetica');

            if (summary.highIssues.length > 0) {
                summary.highIssues.forEach((issue, idx) => {
                    doc.font('Helvetica-Bold').text(`${idx + 1}. ${issue.title}`);
                    if (issue.description) {
                        doc.font('Helvetica').text(truncate(issue.description, 150), { width: 495 });
                    }
                    doc.moveDown(0.2);
                });
                if (summary.highTotal > summary.highIssues.length) {
                    doc.font('Helvetica-Oblique').text(`and ${summary.highTotal - summary.highIssues.length} more in MobSF`);
                }
            } else if (summary.highTotal === null) {
                doc.text('Not included in the MobSF report.');
            } else {
                doc.text('No high-severity issues reported by MobSF.');
            }

            doc.moveDown(0.6);

            // --- DANGEROUS PERMISSIONS ---
            ensureSpace(doc, 90);
            doc.fillColor('#f59e0b').fontSize(12).font('Helvetica-Bold').text('B. DANGEROUS PERMISSIONS REQUESTED');
            doc.moveDown(0.2);
            doc.fillColor('#334155').fontSize(9.5).font('Helvetica');

            if (summary.dangerousPermissions.length > 0) {
                summary.dangerousPermissions.forEach((perm) => {
                    doc.font('Helvetica').text(`• ${perm.name}: ${truncate(perm.description || 'Dangerous permission requested.', 110)}`, { width: 495 });
                    doc.moveDown(0.2);
                });
                if (summary.dangerousTotal > summary.dangerousPermissions.length) {
                    doc.font('Helvetica-Oblique').text(`and ${summary.dangerousTotal - summary.dangerousPermissions.length} more in MobSF`);
                }
            } else if (summary.dangerousTotal === null) {
                doc.text('Not included in the MobSF report.');
            } else {
                doc.text('No dangerous permissions were requested by this application.');
            }

            doc.moveDown(0.6);

            // --- SOURCE CODE FINDINGS ---
            ensureSpace(doc, 90);
            doc.fillColor('#ef4444').fontSize(12).font('Helvetica-Bold').text('C. SOURCE CODE VULNERABILITIES');
            doc.moveDown(0.2);
            doc.fillColor('#334155').fontSize(9.5).font('Helvetica');

            const topCodeFindings = summary.codeFindings.slice(0, 3);
            if (topCodeFindings.length > 0) {
                topCodeFindings.forEach((finding) => {
                    doc.font('Helvetica-Bold').text(`• ${finding.name} (Found in ${finding.files} files)`);
                    if (finding.description) {
                        doc.font('Helvetica').text(truncate(finding.description, 100), { width: 495 });
                    }
                    doc.moveDown(0.2);
                });
                if (summary.codeFindings.length > topCodeFindings.length) {
                    doc.font('Helvetica-Oblique').text(`and ${summary.codeFindings.length - topCodeFindings.length} more in MobSF`);
                }
            } else if (summary.codeFindingsTotal === null) {
                doc.text('Not included in the MobSF report.');
            } else {
                doc.text('No high-severity source code vulnerabilities reported by MobSF.');
            }

            doc.moveDown(0.6);

            // --- HARDCODED SECRETS ---
            ensureSpace(doc, 90);
            doc.fillColor('#8b5cf6').fontSize(12).font('Helvetica-Bold').text('D. POSSIBLE SECRETS IN CODE');
            doc.moveDown(0.2);
            doc.fillColor('#334155').fontSize(9.5).font('Helvetica');

            if (summary.secretsCount !== null && summary.secretsCount > 0) {
                doc.text(`${summary.secretsCount} possible secrets found in the code. See MobSF for details.`, { width: 495 });
            } else if (summary.secretsCount === null) {
                doc.text('Not included in the MobSF report.');
            } else {
                doc.text('No possible secrets reported by MobSF.');
            }

            doc.moveDown(1);

            // --- CHECKLIST ---
            ensureSpace(doc, 90);
            doc.fillColor('#10b981').fontSize(14).font('Helvetica-Bold').text('4. SECURITY CHECKLIST');
            doc.moveTo(50, doc.y).lineTo(doc.page.width - 50, doc.y).stroke('#94a3b8');
            doc.moveDown(0.5);

            doc.fillColor('#334155').fontSize(10).font('Helvetica');
            summary.checklist.forEach((check) => {
                const statusColor = check.status === 'PASS'
                    ? '#10b981'
                    : check.status === 'FAIL'
                        ? '#ef4444'
                        : '#64748b';
                doc.font('Helvetica-Bold').fillColor(statusColor)
                    .text(`[ ${check.status} ] `, { continued: true })
                    .fillColor('#334155').font('Helvetica')
                    .text(check.label);
                doc.moveDown(0.4);
            });

            // --- FOOTER ON EVERY PAGE ---
            const range = doc.bufferedPageRange();
            for (let i = range.start; i < range.start + range.count; i++) {
                doc.switchToPage(i);
                const prevBottom = doc.page.margins.bottom;
                doc.page.margins.bottom = 0;
                doc.fontSize(8.5).font('Helvetica-Oblique').fillColor('#94a3b8')
                    .text(
                        `Automated static analysis by MobSF. Not a substitute for a manual review.   |   Page ${i + 1} of ${range.count}`,
                        50,
                        doc.page.height - 35,
                        { align: 'center', width: doc.page.width - 100, lineBreak: false }
                    );
                doc.page.margins.bottom = prevBottom;
            }

            doc.end();

            stream.on('finish', () => resolve(outputPath));
            stream.on('error', (err) => reject(err));
        } catch (error) {
            reject(error);
        }
    });
};
