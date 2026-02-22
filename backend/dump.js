import axios from 'axios';
import fs from 'fs';

async function dump() {
    try {
        const res = await axios.get('http://localhost:8000/api/v1/scans', {
            headers: { 'Authorization': 'your-secret-api-key' }
        });
        const md5 = res.data.content[0].MD5;
        const report = await axios.post('http://localhost:8000/api/v1/report_json', `hash=${md5}`, {
            headers: { 'Authorization': 'your-secret-api-key', 'Content-Type': 'application/x-www-form-urlencoded' }
        });
        fs.writeFileSync('sample_report.json', JSON.stringify(report.data, null, 2));
        console.log("Dumped to sample_report.json");
    } catch (e) {
        console.error(e.message);
    }
}
dump();
