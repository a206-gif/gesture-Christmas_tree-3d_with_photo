import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const START_PORT = Number(process.env.PORT || 8765);
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2'
};

function openBrowser(url) {
  let command, args;
  if (process.platform === 'win32') {
    command = 'cmd'; args = ['/c', 'start', '', url];
  } else if (process.platform === 'darwin') {
    command = 'open'; args = [url];
  } else {
    command = 'xdg-open'; args = [url];
  }
  try {
    const child = spawn(command, args, { detached: true, stdio: 'ignore' });
    child.on('error', () => {});
    child.unref();
  } catch {}
}

const server = createServer(async (req, res) => {
  try {
    if (!['GET', 'HEAD'].includes(req.method || 'GET')) {
      res.writeHead(405, { 'Allow': 'GET, HEAD' }); res.end('Method Not Allowed'); return;
    }
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    let decoded;
    try { decoded = decodeURIComponent(url.pathname); }
    catch { res.writeHead(400); res.end('Bad Request'); return; }
    const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
    const target = path.resolve(ROOT, relative);
    if (target !== ROOT && !target.startsWith(ROOT + path.sep)) {
      res.writeHead(403); res.end('Forbidden'); return;
    }
    const info = await stat(target);
    if (!info.isFile()) { res.writeHead(404); res.end('Not Found'); return; }
    const body = await readFile(target);
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(target).toLowerCase()] || 'application/octet-stream',
      'Content-Length': body.length,
      'Cache-Control': 'no-store'
    });
    if (req.method === 'HEAD') res.end(); else res.end(body);
  } catch (error) {
    const status = error?.code === 'ENOENT' ? 404 : 500;
    res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(status === 404 ? 'Not Found' : 'Local server error');
  }
});

function listen(port) {
  server.once('error', error => {
    if (error.code === 'EADDRINUSE' && port < START_PORT + 15) listen(port + 1);
    else { console.error(error); process.exitCode = 1; }
  });
  server.listen(port, '127.0.0.1', () => {
    const address = server.address();
    const url = 'http://127.0.0.1:' + address.port + '/index.html';
    console.log('\nPROJECT NOËL is running:\n' + url + '\n');
    console.log('Open the 3D model inspector:\nhttp://127.0.0.1:' + address.port + '/tree-model-test.html');
    console.log('\nKeep this window open while using the site. Press Ctrl+C to stop.');
    setTimeout(() => openBrowser(url), 450);
  });
}
listen(START_PORT);
