'use strict';

// Now Playing from Windows media session (works for Spotify Free/Premium, browsers, any SMTC app; no login).
const { ipcMain, BrowserWindow } = require('electron');
const { spawn } = require('node:child_process');
const path = require('node:path');

let child = null;
let state = { ok: true, active: false };
let restartTimer = null;
let stopped = false;

function broadcast() {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('media:state', state);
  }
}

function start() {
  if (child || stopped) return;
  const script = path.join(__dirname, 'media-session.ps1').replace('app.asar', 'app.asar.unpacked');
  child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script], {
    windowsHide: true, stdio: ['pipe', 'pipe', 'ignore']
  });
  let buffer = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', chunk => {
    buffer += chunk;
    let i;
    while ((i = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, i).trim();
      buffer = buffer.slice(i + 1);
      if (!line.startsWith('{')) continue;
      try {
        const next = JSON.parse(line);
        if (!next.artChanged && state.art && next.title === state.title) next.art = state.art;
        delete next.artChanged;
        state = next;
        broadcast();
      } catch {}
    }
  });
  child.on('exit', () => {
    child = null;
    if (!stopped) restartTimer = setTimeout(start, 5000);
  });
  child.on('error', () => {});
}

function control(action, value) {
  const allowed = ['play', 'pause', 'toggle', 'next', 'previous', 'seek'];
  if (!allowed.includes(action) || !child) return { ok: false };
  const arg = action === 'seek' ? ' ' + Math.max(0, Number(value) || 0) : '';
  child.stdin.write(action + arg + '\n');
  return { ok: true };
}

function setupMediaIPC() {
  ipcMain.handle('media:get', () => state);
  ipcMain.handle('media:control', (_e, { action, value } = {}) => control(action, value));
  start();
}

function stopMedia() {
  stopped = true;
  clearTimeout(restartTimer);
  try { child?.kill(); } catch {}
}

module.exports = { setupMediaIPC, stopMedia, getMediaState: () => state };
