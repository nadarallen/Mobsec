import { config } from './config/env.js';
import axios from 'axios';
import fs from 'fs';

async function fetchReport() {
    try {
        const res = await axios.get(`${config.MOBSF_URL}/api/v1/scans`, {
            headers: { 'Authorization': config.MOBSF_API_KEY }
        });

        if (!res.data.content || res.data.content.length === 0) {
            console.log("No scans found in MobSF.");
            process.exit(0);
        }

        const hash = res.data.content[0].MD5;
        console.log("Found recent hash:", hash);

        const report = await axios.post(`${config.MOBSF_URL}/api/v1/report_json`, `hash=${hash}`, {
            headers: { 'Authorization': config.MOBSF_API_KEY, 'Content-Type': 'application/x-www-form-urlencoded' }
        });

        fs.writeFileSync('mobsf_dump.json', JSON.stringify(report.data, null, 2));
        console.log("Dumped to mobsf_dump.json");
    } catch (e) {
        console.error(e);
    }
}
fetchReport();
