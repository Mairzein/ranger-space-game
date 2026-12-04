// FARLIGHT DRIFT — local static server for play-testing game/.
//   node serve.ts        → http://localhost:8080 (serves game/ at root)
//   node serve.ts 9000   → http://localhost:9000
// Standard library only; serves nothing outside game/.

import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), 'game');
const port = Number(process.argv[2] || '8080');

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.css': 'text/css; charset=utf-8',
};

const server = createServer((req, res) => {
  let raw = req.url?.split('?')[0] ?? '/';
  try {
    raw = decodeURIComponent(raw);
  } catch {
    res.writeHead(400);
    res.end('bad request');
    return;
  }
  const path = normalize(join(root, raw));
  if (!path.startsWith(root)) {
    res.writeHead(403);
    res.end('forbidden');
    return;
  }
  const file = existsSync(path) && statSync(path).isDirectory() ? join(path, 'index.html') : path;
  if (!existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});

server.listen(port, () => {
  console.log(`FARLIGHT DRIFT at http://localhost:${port}/ (?shot=cover|scan|route|emberfall&seed=20261204)`);
});
