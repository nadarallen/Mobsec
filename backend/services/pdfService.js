import PDFDocument from 'pdfkit';
import fs from 'fs';

export const generateExecutivePDF = (scanReport, riskProfile, outputPath) => {
    return new Promise((resolve, reject) => {
        try {
            // A4 Size with strict margins
            const doc = new PDFDocument({ size: 'A4', margin: 50 });
            const stream = fs.createWriteStream(outputPath);
            doc.pipe(stream);

            // --- HEADER ---
            doc.rect(0, 0, doc.page.width, 100).fill('#0f172a'); // Dark Slate Background

            doc.fill('#38bdf8') // Brand Blue
                .fontSize(28)
                .font('Helvetica-Bold')
                .text('SECURITY AUDIT REPORT', 50, 40);

            const rawData = scanReport.rawOutput;

            // --- APP METADATA ---
            doc.moveDown(3);
            doc.fillColor('#1e293b').fontSize(16).font('Helvetica-Bold').text('1. APPLICATION OVERVIEW');
            doc.moveTo(50, doc.y).lineTo(doc.page.width - 50, doc.y).stroke('#94a3b8');
            doc.moveDown(1);

            doc.fillColor('#334155').fontSize(11).font('Helvetica');
            doc.font('Helvetica-Bold').text('App Name: ', { continued: true }).font('Helvetica').text(rawData.app_name || 'N/A');
            doc.font('Helvetica-Bold').text('Package: ', { continued: true }).font('Helvetica').text(rawData.package_name || 'N/A');
            doc.font('Helvetica-Bold').text('Size: ', { continued: true }).font('Helvetica').text(rawData.size || 'N/A');
            doc.font('Helvetica-Bold').text('Target SDK: ', { continued: true }).font('Helvetica').text(rawData.target_sdk || 'N/A');
            doc.font('Helvetica-Bold').text('Scan Date: ', { continued: true }).font('Helvetica').text(new Date().toLocaleDateString());

            // --- RISK ASSESSMENT ---
            doc.moveDown(2);
            doc.fillColor('#1e293b').fontSize(16).font('Helvetica-Bold').text('2. EXECUTIVE SUMMARY');
            doc.moveTo(50, doc.y).lineTo(doc.page.width - 50, doc.y).stroke('#94a3b8');
            doc.moveDown(1);

            // Coloring based on score
            let scoreColor = '#10b981'; // Green
            if (scanReport.securityScore < 80) scoreColor = '#f59e0b'; // Yellow
            if (scanReport.securityScore < 50) scoreColor = '#ef4444'; // Red

            doc.fillColor(scoreColor).fontSize(16).font('Helvetica-Bold').text(`SECURITY SCORE: ${scanReport.securityScore}/100`);
            doc.moveDown(0.5);
            doc.fillColor('#334155').fontSize(12).font('Helvetica-Bold').text(`Risk Category: ${riskProfile.category}`);
            doc.fontSize(11).font('Helvetica').text(`Analysis: ${riskProfile.msg}`);

            // --- VULNERABILITY BREAKDOWN ---
            doc.moveDown(2);
            doc.fillColor('#1e293b').fontSize(16).font('Helvetica-Bold').text('3. VULNERABILITY METRICS');
            doc.moveTo(50, doc.y).lineTo(doc.page.width - 50, doc.y).stroke('#94a3b8');
            doc.moveDown(1);

            // Extract real counts if available, else static
            const trackersCount = rawData.trackers && rawData.trackers.trackers ? rawData.trackers.trackers : 0;
            const certInfo = rawData.certificate_analysis && rawData.certificate_analysis.certificate_info
                ? rawData.certificate_analysis.certificate_info
                : 'No valid certificate data available.';

            doc.fillColor('#334155').fontSize(11).font('Helvetica');
            doc.text(`• Embedded Trackers Detected: ${trackersCount}`);
            doc.moveDown(0.5);
            doc.text(`• Signature Analysis: ${certInfo.substring(0, 120)}...`);
            doc.moveDown(1.5);

            // --- CRITICAL FINDINGS (Manifest / Code) ---
            doc.fillColor('#ef4444').fontSize(12).font('Helvetica-Bold').text('A. HIGH SEVERITY ISSUES');
            doc.moveDown(0.2);
            doc.fillColor('#334155').fontSize(9).font('Helvetica');

            let manifestIssues = rawData.manifest_analysis || [];
            if (!Array.isArray(manifestIssues) && typeof manifestIssues === 'object') {
                manifestIssues = Object.values(manifestIssues).flat();
            }

            const highSeverityIssues = manifestIssues
                .filter(issue => issue.severity === 'high' || issue.severity === 'warning')
                .slice(0, 3); // Limit to top 3 to save space

            if (highSeverityIssues.length > 0) {
                highSeverityIssues.forEach((issue, idx) => {
                    doc.font('Helvetica-Bold').text(`${idx + 1}. ${issue.title || issue.issue || 'Security Risk'}`);
                    doc.font('Helvetica').text(`${(issue.description || 'Misconfiguration error.').substring(0, 150)}...`, { width: 450 });
                    doc.moveDown(0.2);
                });
            } else {
                doc.text('No critical misconfigurations detected in the Android manifest.');
            }

            doc.moveDown(0.5);

            // --- DANGEROUS PERMISSIONS ---
            doc.fillColor('#f59e0b').fontSize(12).font('Helvetica-Bold').text('B. CRITICAL PERMISSIONS GRANTED');
            doc.moveDown(0.2);
            doc.fillColor('#334155').fontSize(9).font('Helvetica');

            const permissions = rawData.permissions || {};
            const dangerousPerms = Object.keys(permissions)
                .map(key => ({ name: key, ...permissions[key] }))
                .filter(p => p.status && (p.status.toLowerCase() === 'dangerous' || p.status.toLowerCase() === 'high'))
                .slice(0, 3); // Limit to 3

            if (dangerousPerms.length > 0) {
                dangerousPerms.forEach((perm) => {
                    const shortName = perm.name.split('.').pop() || perm.name;
                    doc.font('Helvetica').text(`•  ${shortName}: ${(perm.description || perm.info || 'Dangerous privilege granted.').substring(0, 110)}...`, { width: 450 });
                    doc.moveDown(0.2);
                });
            } else {
                doc.text('No notoriously dangerous permissions were requested by this application.');
            }

            console.log('Before C. SOURCE CODE:', doc.y);

            // --- SOURCE CODE VULNERABILITIES ---
            doc.moveDown(0.5);
            console.log('After moveDown:', doc.y);
            doc.fillColor('#ef4444').fontSize(12).font('Helvetica-Bold').text('C. SOURCE CODE VULNERABILITIES');
            console.log('After C header:', doc.y);
            doc.moveDown(0.2);
            doc.fillColor('#334155').fontSize(9).font('Helvetica');

            const codeIssues = rawData.code_analysis || {};
            let criticalCodeFindings = [];

            // MobSF code_analysis is an object of {"Issue Name": { severity: 'high', ... }}
            Object.keys(codeIssues).forEach(issueName => {
                const issueData = codeIssues[issueName];
                if (issueData.metadata && issueData.metadata.severity === 'high') {
                    criticalCodeFindings.push({
                        name: issueName,
                        desc: issueData.metadata.description || 'Critical code vulnerability detected.',
                        files: Object.keys(issueData.files || {}).length
                    });
                }
            });

            criticalCodeFindings = criticalCodeFindings.slice(0, 3); // Limit Top 3

            if (criticalCodeFindings.length > 0) {
                criticalCodeFindings.forEach((finding) => {
                    doc.font('Helvetica-Bold').text(`• ${finding.name} (Found in ${finding.files} files)`);
                    doc.font('Helvetica').text(`${finding.desc.substring(0, 100)}...`, { width: 450 });
                    doc.moveDown(0.2);
                });
            } else {
                doc.text('No critical source code vulnerabilities or injection flaws detected.');
            }

            doc.moveDown(0.5);

            // --- HARDCODED SECRETS & MALWARE ---
            doc.fillColor('#8b5cf6').fontSize(12).font('Helvetica-Bold').text('D. HARDCODED SECRETS & TOKENS');
            doc.moveDown(0.2);
            doc.fillColor('#334155').fontSize(9).font('Helvetica');

            const secrets = rawData.secrets || [];
            if (secrets.length > 0) {
                doc.text(`WARNING: ${secrets.length} potential hardcoded secrets/API keys were discovered in the source code.`, { width: 450 });
                secrets.slice(0, 3).forEach((secret, idx) => {
                    doc.font('Helvetica-Oblique').text(`  ${idx + 1}. Pattern Match: ${secret.substring(0, 50)}...`);
                });
            } else {
                doc.text('No cleartext API keys, passwords, or hardcoded secrets detected.');
            }

            doc.moveDown(1);

            // --- PRE-PRODUCTION CHECKLIST ---
            doc.fillColor('#10b981').fontSize(14).font('Helvetica-Bold').text('4. PRE-PRODUCTION SECURITY CHECKLIST');
            doc.moveTo(50, doc.y).lineTo(doc.page.width - 50, doc.y).stroke('#94a3b8');
            doc.moveDown(0.5);

            doc.fillColor('#334155').fontSize(10).font('Helvetica');

            const checks = [
                { label: 'Debug/Test Flags Disabled?', passed: rawData.manifest_analysis ? !JSON.stringify(rawData.manifest_analysis).includes('android:debuggable="true"') : true },
                { label: 'Cleartext (HTTP) Traffic Disabled?', passed: rawData.manifest_analysis ? !JSON.stringify(rawData.manifest_analysis).includes('cleartextTrafficPermitted="true"') : true },
                { label: 'App signed with Valid Production Certificate?', passed: certInfo && !certInfo.includes('Debug') && !certInfo.includes('vulnerable') },
                { label: 'No Critical Hardcoded Secrets?', passed: secrets.length === 0 },
                { label: 'High Severity Code Issues Remediated?', passed: criticalCodeFindings.length === 0 }
            ];

            // Render Checklist
            checks.forEach(check => {
                doc.font('Helvetica-Bold').fillColor(check.passed ? '#10b981' : '#ef4444')
                    .text(`[ ${check.passed ? 'PASS' : 'FAIL'} ] `, { continued: true })
                    .fillColor('#334155').font('Helvetica')
                    .text(check.label);
                doc.moveDown(0.5);
            });

            // --- FOOTER ---
            const pageHeight = doc.page.height;
            doc.fontSize(9).font('Helvetica-Oblique').fillColor('#94a3b8')
                .text('Automated Analysis Engine - MobSF Integration Pipeline', 50, pageHeight - 50, { align: 'center' });

            doc.end();

            stream.on('finish', () => resolve(outputPath));
            stream.on('error', (err) => reject(err));
        } catch (error) {
            reject(error);
        }
    });
};
