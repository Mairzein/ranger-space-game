// Dev server only (never bundled as game code): serves game/ at localhost:8080.
// Run: node serve.ts [--host]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const host = process.argv.includes('--host') ? '0.0.0.0' : '127.0.0.1';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
    const path = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
    const file = join(here, 'game', path);
    if (!file.startsWith(join(here, 'game'))) { res.writeHead(403); res.end(); return; }
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
});
server.listen(8080, host, () => console.log(`FARLIGHT DRIFT E2 dev server: http://${host}:8080/`));
