import http from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { networkInterfaces } from 'node:os';

const root = path.dirname(fileURLToPath(import.meta.url));
const lan = process.argv.includes('--lan');
const host = lan ? '0.0.0.0' : '127.0.0.1';
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };
const server = http.createServer(async (request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') { response.writeHead(405, { Allow: 'GET, HEAD' }).end(); return; }
  try {
    const url = new URL(request.url, 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);
    const filename = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!filename.startsWith(root + path.sep) || !mime[path.extname(filename)]) { response.writeHead(404).end('Not found'); return; }
    const info = await stat(filename);
    if (!info.isFile()) { response.writeHead(404).end('Not found'); return; }
    response.writeHead(200, { 'Content-Type': mime[path.extname(filename)], 'Content-Length': info.size, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    if (request.method === 'HEAD') response.end();
    else createReadStream(filename).pipe(response);
  } catch { response.writeHead(404).end('Not found'); }
});
let port = Number(process.env.PORT || 4185), retries = 0;
server.on('error', (error) => {
  if (error.code === 'EADDRINUSE' && retries++ < 20) { server.listen(++port, host); return; }
  console.error('Не удалось запустить сервер:', error.message);
  process.exitCode = 1;
});
server.on('listening', () => {
  const url = 'http://127.0.0.1:' + port;
  console.log('Лабиринт: ' + url);
  if (lan) for (const addresses of Object.values(networkInterfaces())) for (const address of addresses || []) {
    if (address.family === 'IPv4' && !address.internal) console.log('Телефон в той же сети: http://' + address.address + ':' + port);
  }
  console.log('Не закрывайте это окно во время игры. Для остановки нажмите Ctrl+C.');
  if (process.argv.includes('--open')) {
    const command = process.platform === 'win32' ? 'cmd' : process.platform === 'darwin' ? 'open' : 'xdg-open';
    const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
    spawn(command, args, { windowsHide: true, stdio: 'ignore' }).on('error', () => console.log('Откройте адрес игры вручную в браузере.'));
  }
});
server.listen(port, host);
process.on('SIGINT', () => server.close(() => process.exit(0)));
process.on('SIGTERM', () => server.close(() => process.exit(0)));
