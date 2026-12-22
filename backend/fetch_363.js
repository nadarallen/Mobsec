import { config } from './config/env.js';
import axios from 'axios';
import fs from 'fs';

axios.post(`${config.MOBSF_URL}/api/v1/report_json`, `hash=36330cf3d7d5f9b54fc652d23f6195d3`, {
    headers: { 'Authorization': config.MOBSF_API_KEY, 'Content-Type': 'application/x-www-form-urlencoded' }
}).then(res => {
    fs.writeFileSync('mobsf_report_363.json', JSON.stringify(res.data, null, 2));
    console.log("Done");
}).catch(e => console.error(e.message));
