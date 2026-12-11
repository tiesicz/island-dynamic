'use strict';

// Robo Island main process: starts the island window, the feature backends, tray and global shortcuts.
const { app, ipcMain, shell, Tray, Menu, nativeImage, globalShortcut, powerMonitor } = require('electron');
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

// Ctrl+Alt+1..8 open these, in this order (same order as the Home launcher).
const APP_VIEWS = ['media', 'chat', 'today', 'focus', 'project', 'monitor', 'ai-settings', 'settings'];
const ICON = path.join(__dirname, 'assets', 'icon.png');

let island = null;
let tray = null;
const command = cmd => island?.send('island:command', cmd);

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
  tray.setToolTip('Robo Island');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open (Ctrl+Alt+T)', click: () => command({ type: 'toggle' }) },
    { label: 'Tuck away / bring back (Ctrl+Alt+H)', click: () => island.toggleTucked() },
    { type: 'separator' },
    { label: 'Settings', click: () => command({ type: 'view', view: 'settings' }) },
    { label: 'AI Setup', click: () => command({ type: 'view', view: 'ai-settings' }) },
    { type: 'separator' },
    { label: 'Quit Robo Island', click: () => app.quit() }
  ]));
  tray.on('click', () => command({ type: 'toggle' }));
}

function setupShortcuts() {
  const keys = {
    'CommandOrControl+Alt+T': () => command({ type: 'toggle' }),
    'CommandOrControl+Alt+H': () => island.toggleTucked()
  };
  APP_VIEWS.forEach((view, i) => { keys[`CommandOrControl+Alt+${i + 1}`] = () => command({ type: 'view', view }); });
  const busy = Object.entries(keys).filter(([accel, fn]) => { try { return !globalShortcut.register(accel, fn); } catch { return true; } });
  if (busy.length) console.warn('[Robo Island] shortcuts taken by another app:', busy.map(([a]) => a).join(', '));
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
  setupTray();
  setupShortcuts();
  powerMonitor.on('resume', () => island.place());
  powerMonitor.on('unlock-screen', () => island.place());
  if (process.env.ROBO_SHOTS) {
    const views = process.env.ROBO_SHOTS_VIEWS ? process.env.ROBO_SHOTS_VIEWS.split(',') : ['home', ...APP_VIEWS];
    require('./src/main/dev-shots.js').runShots(island, process.env.ROBO_SHOTS, views);
  }
});

app.on('second-instance', () => command({ type: 'toggle' }));
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('before-quit', () => { island?.stop(); stopMedia(); stopToday(); stopSystem(); stopMonitor(); });
app.on('window-all-closed', () => app.quit());
