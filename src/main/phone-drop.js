'use strict';

// Phone drop: while switched on, a small page on the local network (port 47830) lets a phone upload files.
// The QR link carries a random token that changes every time drop is switched on. Files go to Downloads\Island Drop.
const { app, ipcMain, Notification } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const QRCode = require('qrcode');

const PORT = 47830;
const MAX_BYTES = 2 * 1024 ** 3;
let server = null, token = '', onFile = () => {};

function lanAddress() {
  const all = Object.values(os.networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal);
  const isPrivate = ip => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
  return (all.find(a => isPrivate(a.address)) || all[0])?.address || '';
}

const tokenOk = given => {
  const a = Buffer.from(String(given || '')), b = Buffer.from(token);
  return token && a.length === b.length && crypto.timingSafeEqual(a, b);
};

// Windows-safe, non-colliding file name in the drop folder.
function targetPath(name) {
  const dir = path.join(app.getPath('downloads'), 'Island Drop');
  fs.mkdirSync(dir, { recursive: true });
  const clean = path.basename(String(name || 'file')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 120) || 'file';
  const { name: stem, ext } = path.parse(clean);
  let file = path.join(dir, clean);
  for (let n = 2; fs.existsSync(file); n++) file = path.join(dir, `${stem} (${n})${ext}`);
  return file;
}

const PAGE = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Island Drop</title>
<style>body{font:16px system-ui;background:#000;color:#fff;margin:0;padding:28px;text-align:center}label{display:block;margin:30px auto;padding:40px 10px;border:2px dashed #c6e994;border-radius:20px;color:#c6e994}input{display:none}#log{color:#aaa;font-size:14px;text-align:left}</style>
<h2>Send to your PC</h2><label>Tap to choose files<input id="f" type="file" multiple></label><div id="log"></div>
<script>
const log = t => { const p = document.createElement('div'); p.textContent = t; document.getElementById('log').prepend(p); return p; };
document.getElementById('f').onchange = async e => {
  for (const file of e.target.files) {
    const line = log('Sending ' + file.name + '…');
    const url = '/upload' + location.search + '&name=' + encodeURIComponent(file.name);
    const res = await fetch(url, { method: 'PUT', body: file }).catch(() => null);
    line.textContent = (res && res.ok ? '✓ ' : '✗ ') + file.name;
  }
};
</script>`;

function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  if (!tokenOk(url.searchParams.get('k'))) { res.writeHead(403).end('Link expired. Scan the QR code again.'); return; }
  if (req.method === 'GET' && url.pathname === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(PAGE); return; }
  if (req.method !== 'PUT' || url.pathname !== '/upload') { res.writeHead(404).end(); return; }
  const file = targetPath(url.searchParams.get('name'));
  const out = fs.createWriteStream(file);
  let size = 0;
  req.on('data', chunk => {
    size += chunk.length;
    if (size > MAX_BYTES) { req.destroy(); out.destroy(); fs.rm(file, { force: true }, () => {}); }
  });
  req.pipe(out);
  out.on('finish', () => {
    res.writeHead(200).end('ok');
    onFile(file);
    try { new Notification({ title: 'File received', body: path.basename(file), silent: true }).show(); } catch {}
  });
  out.on('error', () => { if (!res.headersSent) res.writeHead(500).end(); });
}

async function info() {
  if (!server) return { on: false };
  const url = `http://${lanAddress()}:${PORT}/?k=${token}`;
  return { on: true, url, qr: await QRCode.toDataURL(url, { margin: 1, width: 220 }) };
}

function setOn(on) {
  if (!on) { server?.close(); server = null; token = ''; return Promise.resolve(); }
  if (server) return Promise.resolve();
  token = crypto.randomBytes(12).toString('hex');
  return new Promise((resolve, reject) => {
    server = http.createServer(handle);
    server.once('error', err => { server = null; reject(err.code === 'EADDRINUSE' ? new Error(`Port ${PORT} is busy`) : err); });
    server.listen(PORT, '0.0.0.0', resolve);
  });
}

function setupPhoneDropIPC({ onFile: cb }) {
  onFile = cb;
  ipcMain.handle('drop:info', () => info());
  ipcMain.handle('drop:set', async (_e, on) => {
    try { await setOn(Boolean(on)); return { ok: true, ...(await info()) }; } catch (err) { return { ok: false, error: err.message }; }
  });
}

module.exports = { setupPhoneDropIPC, stopPhoneDrop: () => setOn(false), _test: { targetPath } };
