'use strict';

// Island Dynamic main process: starts the island window, the feature backends, tray and global shortcuts.
const { app, ipcMain, shell, Tray, Menu, nativeImage, globalShortcut, powerMonitor, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); } // the running copy toggles instead

app.commandLine.appendSwitch('disable-gpu-shader-disk-cache'); // avoids cache warnings in portable data folders

const { createIslandWindow } = require('./src/main/island-window.js');
const { setupAIIPC } = require('./src/main/ai.js');
const { setupSpotifyIPC } = require('./src/main/spotify.js');
const { setupTodayIPC, stopToday } = require('./src/main/today.js');
const { setupMediaIPC, stopMedia } = require('./src/main/media.js');
const { setupMonitorIPC, stopMonitor } = require('./src/main/ai-monitor.js');
const { setupProjectIPC } = require('./src/main/project.js');
const { setupLyricsIPC } = require('./src/main/lyrics.js');
const { setupSystemIPC, stopSystem } = require('./src/main/system.js');
const { setupConnectionsIPC } = require('./src/main/connections.js');
const { setupPhoneDropIPC, stopPhoneDrop } = require('./src/main/phone-drop.js');
const { addToShelf } = require('./src/main/today.js');

// Ctrl+Alt+1..8 open these, in this order (same order as the Home launcher).
const APP_VIEWS = ['media', 'chat', 'today', 'focus', 'project', 'monitor', 'ai-settings', 'settings'];
const ICON = path.join(__dirname, 'assets', 'icon.png');

let island = null;
let tray = null;
let settingsWin = null;
const command = cmd => island?.send('island:command', cmd);

// Separate settings window (settings.html). `page` picks the section.
function openSettings(page) {
  if (APP_VIEWS.includes(page) && page !== 'settings') { command({ type: 'view', view: page }); return; }
  if (settingsWin && !settingsWin.isDestroyed()) { settingsWin.show(); settingsWin.focus(); return settingsWin; }
  settingsWin = new BrowserWindow({
    width: 940, height: 640, minWidth: 760, minHeight: 480, title: 'Settings', icon: ICON,
    backgroundColor: '#0b0d0c', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  settingsWin.loadFile(path.join(__dirname, 'settings.html'), { query: page ? { page } : {} });
  settingsWin.on('closed', () => { settingsWin = null; });
  return settingsWin;
}

// ---- Global shortcuts (editable in Settings → Keyboard shortcuts) ----
const KEYS_FILE = path.join(app.getPath('userData'), 'keys.json');
const DEFAULT_KEYS = { toggle: 'CommandOrControl+Alt+T', tuck: 'CommandOrControl+Alt+H' };
APP_VIEWS.forEach((view, i) => { DEFAULT_KEYS[view] = `CommandOrControl+Alt+${i + 1}`; });
let keys = { ...DEFAULT_KEYS };
try { keys = { ...keys, ...JSON.parse(fs.readFileSync(KEYS_FILE, 'utf8')) }; } catch {}

function keyAction(id) {
  if (id === 'toggle') return () => command({ type: 'toggle' });
  if (id === 'tuck') return () => island.toggleTucked();
  if (id === 'settings') return () => openSettings();
  return () => command({ type: 'view', view: id });
}

// Registers all shortcuts; returns the ones another app already owns.
function applyKeys() {
  globalShortcut.unregisterAll();
  const busy = [];
  for (const [id, accel] of Object.entries(keys)) {
    if (!accel || !(id in DEFAULT_KEYS)) continue;
    try { if (!globalShortcut.register(accel, keyAction(id))) busy.push(accel); } catch { busy.push(accel); }
  }
  if (busy.length) console.warn('[Island Dynamic] shortcuts taken by another app:', busy.join(', '));
  return busy;
}

function setupAppIPC() {
  ipcMain.handle('app:open-url', (_e, url) => {
    const target = String(url || '');
    if (!/^(https:\/\/|spotify:)/i.test(target)) return { ok: false };
    shell.openExternal(target).catch(() => {});
    return { ok: true };
  });
  const settings = () => ({ startWithWindows: app.getLoginItemSettings().openAtLogin, version: app.getVersion() });
  ipcMain.handle('app:settings-get', settings);
  ipcMain.handle('app:settings-set', (_e, p = {}) => {
    if (typeof p.startWithWindows === 'boolean') {
      app.setLoginItemSettings({ openAtLogin: p.startWithWindows, path: process.execPath, args: app.isPackaged ? [] : [app.getAppPath()] });
    }
    return settings();
  });
}

function setupTray() {
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }));
  tray.setToolTip('Island Dynamic');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open (Ctrl+Alt+T)', click: () => command({ type: 'toggle' }) },
    { label: 'Tuck away / bring back (Ctrl+Alt+H)', click: () => island.toggleTucked() },
    { type: 'separator' },
    { label: 'Settings', click: () => openSettings() },
    { label: 'AI Setup', click: () => command({ type: 'view', view: 'ai-settings' }) },
    { type: 'separator' },
    { label: 'Quit Island Dynamic', click: () => app.quit() }
  ]));
  tray.on('click', () => command({ type: 'toggle' }));
}

app.whenReady().then(() => {
  island = createIslandWindow({ root: __dirname, icon: ICON });
  setupAppIPC();
  setupAIIPC({ captureScreen: () => island.captureScreen() });
  setupSpotifyIPC();
  setupTodayIPC();
  setupMediaIPC();
  setupMonitorIPC();
  setupProjectIPC();
  setupLyricsIPC();
  setupSystemIPC({ onFullscreen: s => island.setFullscreenApp(s.full) });
  setupConnectionsIPC();
  setupPhoneDropIPC({ onFile: addToShelf });
  ipcMain.on('settings:open', (_e, page) => openSettings(typeof page === 'string' ? page : undefined));
  ipcMain.handle('keys:get', () => ({ map: keys, defaults: DEFAULT_KEYS }));
  ipcMain.handle('keys:set', (_e, map = {}) => {
    for (const id of Object.keys(DEFAULT_KEYS)) if (typeof map[id] === 'string') keys[id] = map[id].slice(0, 60);
    try { fs.writeFileSync(KEYS_FILE, JSON.stringify(keys)); } catch {}
    return { ok: true, busy: applyKeys() };
  });
  setupTray();
  applyKeys();
  powerMonitor.on('resume', () => island.place());
  powerMonitor.on('unlock-screen', () => island.place());
  if (process.env.ROBO_SHOTS) {
    const views = process.env.ROBO_SHOTS_VIEWS ? process.env.ROBO_SHOTS_VIEWS.split(',') : ['home', ...APP_VIEWS];
    require('./src/main/dev-shots.js').runShots(island, process.env.ROBO_SHOTS, views, openSettings);
  }
});

app.on('second-instance', () => command({ type: 'toggle' }));
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('before-quit', () => { island?.stop(); stopPhoneDrop(); stopMedia(); stopToday(); stopSystem(); stopMonitor(); });
app.on('window-all-closed', () => {}); // closing Settings must not quit; Quit is in the tray
