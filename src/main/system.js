'use strict';

// System facts for the island: CPU/RAM load, and game mode (hide while a full-screen app is in front).
const { ipcMain, BrowserWindow } = require('electron');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

let lastCpu = os.cpus();
let cpuPercent = 0;

function sampleCpu() {
  const now = os.cpus();
  let idle = 0, total = 0;
  now.forEach((c, i) => {
    const prev = lastCpu[i]?.times || c.times;
    for (const k of Object.keys(c.times)) total += c.times[k] - prev[k];
    idle += c.times.idle - prev.idle;
  });
  lastCpu = now;
  if (total > 0) cpuPercent = Math.round(100 * (1 - idle / total));
}

let wifi = null; // { ssid, signal } or null when not on Wi-Fi
function sampleWifi() {
  require('node:child_process').execFile('netsh', ['wlan', 'show', 'interfaces'], { windowsHide: true, timeout: 5000 }, (err, out) => {
    if (err) { wifi = null; return; }
    const ssid = /^\s*SSID\s*:\s*(.+)$/m.exec(out)?.[1]?.trim();
    const signal = /(\d+)\s*%/.exec(out)?.[1];
    wifi = ssid ? { ssid, signal: signal ? Number(signal) : null } : null;
  });
}

function stats() {
  return { cpu: cpuPercent, ram: Math.round(100 * (1 - os.freemem() / os.totalmem())), wifi };
}

let stopped = false;
let fullscreen = { full: false, exe: '' };
let volume = { level: null, muted: false };
const children = {};

// Runs a PowerShell script that prints one JSON object per line; restarts it if it dies.
function runScript(name, onJson, withStdin = false) {
  if (children[name] || stopped) return;
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, name).replace('app.asar', 'app.asar.unpacked')],
    { windowsHide: true, stdio: [withStdin ? 'pipe' : 'ignore', 'pipe', 'ignore'] });
  children[name] = child;
  let buffer = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', chunk => {
    buffer += chunk;
    let i;
    while ((i = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, i); buffer = buffer.slice(i + 1);
      try { onJson(JSON.parse(line)); } catch {}
    }
  });
  child.on('exit', () => { children[name] = null; if (!stopped) setTimeout(() => runScript(name, onJson, withStdin), 5000); });
  child.on('error', () => {});
}

function broadcast(channel, data) {
  for (const win of BrowserWindow.getAllWindows()) if (!win.isDestroyed()) win.webContents.send(channel, data);
}

function setupSystemIPC({ onFullscreen }) {
  setInterval(sampleCpu, 2000).unref?.();
  sampleWifi();
  setInterval(sampleWifi, 15000).unref?.();
  ipcMain.handle('system:stats', () => stats());
  runScript('fullscreen-watch.ps1', state => { fullscreen = state; onFullscreen(state); });
  runScript('volume.ps1', state => { volume = state; broadcast('volume:state', state); }, true);
  ipcMain.handle('volume:get', () => volume);
  ipcMain.handle('volume:set', (_e, { level, muted } = {}) => {
    const child = children['volume.ps1'];
    if (!child) return { ok: false };
    if (Number.isFinite(level)) child.stdin.write(`set ${Math.round(Math.max(0, Math.min(100, level)))}\n`);
    if (typeof muted === 'boolean') child.stdin.write(`mute ${muted ? 1 : 0}\n`);
    return { ok: true };
  });
}

function stopSystem() {
  stopped = true;
  for (const child of Object.values(children)) { try { child?.kill(); } catch {} }
}

module.exports = { setupSystemIPC, stopSystem, getFullscreen: () => fullscreen };
