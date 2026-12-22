import { config } from './config/env.js';
import axios from 'axios';
import fs from 'fs';

async function dump() {
    try {
        const res = await axios.get(`${config.MOBSF_URL}/api/v1/scans`, {
            headers: { 'Authorization': config.MOBSF_API_KEY }
        });
        const md5 = res.data.content[0].MD5;
        const report = await axios.post(`${config.MOBSF_URL}/api/v1/report_json`, `hash=${md5}`, {
            headers: { 'Authorization': config.MOBSF_API_KEY, 'Content-Type': 'application/x-www-form-urlencoded' }
        });
        fs.writeFileSync('sample_report.json', JSON.stringify(report.data, null, 2));
        console.log("Dumped to sample_report.json");
    } catch (e) {
        console.error(e.message);
    }
}
dump();
