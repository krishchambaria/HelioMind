// Downloads the two licensed photographs used by the landing page into public/landing/.
// Run once from the frontend folder with network access:  npm run landing:images
// Sources are Wikimedia Commons file pages; licences are recorded in public/landing/CREDITS.txt.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'landing');
const IMAGES = [
  { file: 'hero-solar-research.jpg', commons: 'Solar_panel_research,_Sandia_National_Laboratories,_2021.jpg', width: 1800 },
  { file: 'esp32-board.jpg', commons: 'ESP32-C3_RISC-V_NodeMCU_board.jpg', width: 1200 },
];

await mkdir(OUT, { recursive: true });
let failed = 0;
for (const { file, commons, width } of IMAGES) {
  const url = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(commons)}?width=${width}`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'HelioMind-landing-assets/1.0 (image download script)' }, redirect: 'follow' });
    const type = res.headers.get('content-type') || '';
    if (!res.ok || !type.startsWith('image/')) throw new Error(`HTTP ${res.status} ${type}`);
    const buf = Buffer.from(await res.arrayBuffer());
    await writeFile(join(OUT, file), buf);
    console.log(`ok     ${file}  (${Math.round(buf.length / 1024)} KB)`);
  } catch (err) {
    failed += 1;
    console.error(`FAILED ${file}: ${err.message}\n       download manually from https://commons.wikimedia.org/wiki/File:${commons}`);
  }
}
process.exit(failed ? 1 : 0);
