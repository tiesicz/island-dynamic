'use strict';

// Project mode: pick a folder, index its text files in memory, search names + contents. Read-only.
const { ipcMain, dialog, shell, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');

const IGNORE_DIRS = new Set(['.git', 'node_modules', 'dist', 'build', 'out', '.next', '.cache', 'coverage', '__pycache__', '.venv', 'venv', 'target', '.idea', '.vs', 'bin', 'obj', 'user-data']);
const SECRET_FILE = /^(\.env(\..*)?|.*\.(pem|key|p12|pfx|keystore)|id_rsa.*|credentials.*|secrets?\..*)$/i;
const TEXT_EXT = /\.(js|cjs|mjs|jsx|ts|tsx|json|html?|css|scss|md|txt|py|rb|go|rs|java|kt|cs|cpp|cc|c|h|hpp|php|sh|ps1|bat|cmd|yml|yaml|toml|ini|xml|svg|sql|vue|svelte|lua|swift|dart)$/i;
const MAX_FILES = 5000;
const MAX_BYTES = 512 * 1024;

let root = '';
let files = []; // { rel, text, lower }
let scanning = false;

async function scan(dir) {
  const out = [];
  async function walk(current) {
    if (out.length >= MAX_FILES) return;
    let entries;
    try { entries = await fs.readdir(current, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (out.length >= MAX_FILES) return;
      const full = path.join(current, e.name);
      if (e.isDirectory()) { if (!IGNORE_DIRS.has(e.name) && !e.name.startsWith('.')) await walk(full); continue; }
      if (!e.isFile() || SECRET_FILE.test(e.name) || !TEXT_EXT.test(e.name)) continue;
      try {
        const stat = await fs.stat(full);
        if (stat.size > MAX_BYTES) continue;
        const text = await fs.readFile(full, 'utf8');
        if (text.includes('\u0000')) continue;
        out.push({ rel: path.relative(dir, full).replace(/\\/g, '/'), text, lower: text.toLowerCase() });
      } catch {}
    }
  }
  await walk(dir);
  return out;
}

function search(query, limit = 40) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return files.slice(0, limit).map(f => ({ rel: f.rel, line: 0, snippet: '', score: 0 }));
  const terms = q.split(/\s+/).filter(Boolean);
  const results = [];
  for (const f of files) {
    const name = f.rel.toLowerCase();
    let score = 0;
    for (const t of terms) {
      if (path.basename(name).includes(t)) score += 50;
      else if (name.includes(t)) score += 20;
    }
    const first = f.lower.indexOf(terms[0]);
    let line = 0, snippet = '';
    if (first >= 0) {
      let count = 0, i = -1;
      while ((i = f.lower.indexOf(terms[0], i + 1)) >= 0 && count < 50) count++;
      score += 10 + Math.min(count, 20);
      for (const t of terms.slice(1)) if (f.lower.includes(t)) score += 10;
      line = f.text.slice(0, first).split('\n').length;
      snippet = f.text.split('\n')[line - 1].trim().slice(0, 160);
    }
    if (score > 0) results.push({ rel: f.rel, line, snippet, score });
  }
  return results.sort((a, b) => b.score - a.score || a.rel.length - b.rel.length).slice(0, limit);
}

function info() {
  return { root, name: path.basename(root), count: files.length, scanning, capped: files.length >= MAX_FILES };
}

async function load(dir) {
  root = dir; scanning = true; files = [];
  try { files = await scan(dir); } finally { scanning = false; }
  return info();
}

function setupProjectIPC() {
  ipcMain.handle('project:choose', async event => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'], title: 'Choose a project folder' });
    if (r.canceled || !r.filePaths[0]) return info();
    return load(r.filePaths[0]);
  });
  ipcMain.handle('project:get', () => info());
  ipcMain.handle('project:rescan', () => (root ? load(root) : info()));
  ipcMain.handle('project:search', (_e, query) => ({ ...info(), results: search(query) }));
  ipcMain.handle('project:read', (_e, rel) => {
    const f = files.find(x => x.rel === rel); // only indexed files: no path traversal
    return f ? { ok: true, rel, text: f.text } : { ok: false, error: 'Not in project' };
  });
  ipcMain.handle('project:reveal', (_e, rel) => {
    if (!files.some(x => x.rel === rel)) return { ok: false };
    shell.showItemInFolder(path.join(root, rel));
    return { ok: true };
  });
}

module.exports = { setupProjectIPC, _test: { search, setFiles: f => { files = f; } } };
