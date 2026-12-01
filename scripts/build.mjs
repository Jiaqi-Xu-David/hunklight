import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createReport } from '../src/report.mjs';
const diff = await readFile(new URL('../examples/demo.diff', import.meta.url), 'utf8');
const html = await createReport(diff, { title: 'Session hardening & retry backoff', sample: true });
await mkdir(new URL('../dist/', import.meta.url), { recursive: true });
await writeFile(new URL('../dist/index.html', import.meta.url), html);
await writeFile(new URL('../dist/.nojekyll', import.meta.url), '');
console.log(`Built dist/index.html (${(Buffer.byteLength(html) / 1024).toFixed(1)} KiB). No external assets.`);
