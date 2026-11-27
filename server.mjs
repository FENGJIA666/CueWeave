import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BoothTransferError, createDesk } from './engine/plan.mjs';

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), 'static');
const plan = process.env.CUEWEAVE_SHOW
  ? createDesk(readFileSync(process.env.CUEWEAVE_SHOW, 'utf8'))
  : createDesk();
const port = Number(process.env.PORT ?? 43269);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT must be an integer from 0 to 65535.');

const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.ico': 'image/x-icon'
};

const server = createServer(async (req, res) => {
  function send(status, type, body, headers = {}) {
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
    res.end(req.method === 'HEAD' ? undefined : body);
  }
  function error(status, message, headers) {
    send(status, 'application/json; charset=utf-8', JSON.stringify({ error: message }), headers);
  }
  if (!['GET', 'HEAD'].includes(req.method)) return error(405, 'Use GET or HEAD.', { Allow: 'GET, HEAD' });
  let url, path;
  try {
    url = new URL(req.url, 'http://localhost');
    path = decodeURIComponent(url.pathname);
  } catch {
    return error(400, 'Invalid request path.');
  }
  if (path.includes('\0') || path.includes('\\')) return error(400, 'Invalid request path.');
  if (path === '/api/plan') {
    const operator = url.searchParams.get('booth');
    if (url.searchParams.getAll('dutyStart').length > 1) return error(400, 'Choose one duty start time.');
    if (url.searchParams.getAll('booth').length > 1 || (operator !== null && !/^[a-z0-9_-]{1,64}$/.test(operator))) {
      return error(400, 'Choose one booth operator ID from the prompt book.');
    }
    try {
      send(200, 'application/json; charset=utf-8', JSON.stringify(plan(operator, url.searchParams.get('dutyStart'))));
    } catch (cause) {
      if (cause instanceof RangeError) return error(400, cause.message);
      if (cause instanceof BoothTransferError) return error(422, cause.message);
      console.error('Plan calculation failed:', cause.message);
      error(500, 'Unable to calculate a plan from the prompt book.');
    }
    return;
  }
  const file = resolve(webRoot, '.' + (path === '/' ? '/index.html' : path));
  if (!file.startsWith(webRoot + sep)) return error(404, 'File not found.');
  try {
    send(200, types[extname(file)] ?? 'application/octet-stream', await readFile(file));
  } catch (cause) {
    if (cause.code === 'ENOENT' || cause.code === 'EISDIR' || cause.code === 'ENOTDIR') return error(404, 'File not found.');
    error(500, 'Unable to read the requested file.');
  }
});

server.on('error', cause => {
  console.error(cause.code === 'EADDRINUSE'
    ? `Port ${port} is in use. Set PORT to another local port and restart.`
    : cause.message);
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => console.log(`CueWeave is open at http://127.0.0.1:${server.address().port}`));
