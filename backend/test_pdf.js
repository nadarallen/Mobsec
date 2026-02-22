import mongoose from 'mongoose';
import { Scan } from './models/Scan.js';
import { generateExecutivePDF } from './services/pdfService.js';

async function generateTest() {
    try {
        await mongoose.connect('mongodb://127.0.0.1:27017/mobsfDB');
        console.log('Connected to DB');
        const scan = await Scan.findOne().sort({ createdAt: -1 });
        if (!scan) {
            console.log('No scans found.');
            process.exit(0);
        }

        console.log('Found scan:', scan._id);
        const riskProfile = { category: 'High', msg: 'Multiple issues' };
        await generateExecutivePDF(scan, riskProfile, './test_report.pdf');
        console.log('PDF Generated to test_report.pdf');
        process.exit(0);
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
}
generateTest();
