import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createReport } from '../src/report.mjs';
const port = Number(process.env.PORT || 4173);
const server = createServer(async (req, res) => {
  if (req.url === '/favicon.ico') { res.writeHead(204); res.end(); return; }
  if (req.url !== '/' && req.url !== '/index.html') { res.writeHead(404); res.end('Not found'); return; }
  try {
    const diff = await readFile(new URL('../examples/demo.diff', import.meta.url), 'utf8');
    const html = await createReport(diff, { title: 'Session hardening & retry backoff', sample: true });
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(html);
  } catch (error) { res.writeHead(500); res.end('Preview build failed. See terminal.'); console.error(error); }
});
server.listen(port, '127.0.0.1', () => console.log(`Hunklight preview: http://127.0.0.1:${port}`));
