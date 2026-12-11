'use strict';

// The island window: a transparent, always-on-top strip at the top of the chosen screen.
// The page reports the rect of the island; mouse events outside it pass through to the desktop.
const { app, BrowserWindow, screen, desktopCapturer, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const BASE = { width: 860, height: 420 }; // room for two widget rows; transparent and click-through outside the island
const FLOAT_GAP = 8;
const PREFS_FILE = () => path.join(app.getPath('userData'), 'window.json');

const state = {
  win: null,
  prefs: { displayId: null, gameMode: true },
  scale: 1,
  floating: false,
  hitRect: null,     // in page px, from the renderer
  catching: false,   // window currently takes mouse events
  tucked: false,     // hidden by the user
  fullscreenApp: false,
  lastPointer: ''
};
try { Object.assign(state.prefs, JSON.parse(fs.readFileSync(PREFS_FILE(), 'utf8'))); } catch {}
const savePrefs = () => { try { fs.writeFileSync(PREFS_FILE(), JSON.stringify(state.prefs)); } catch {} };
const alive = () => state.win && !state.win.isDestroyed();

function display() {
  return screen.getAllDisplays().find(d => d.id === state.prefs.displayId) || screen.getPrimaryDisplay();
}

function place() {
  if (!alive()) return;
  const area = display().bounds;
  const width = Math.round(BASE.width * state.scale), height = Math.round(BASE.height * state.scale);
  const target = { x: Math.round(area.x + (area.width - width) / 2), y: area.y + (state.floating ? Math.round(FLOAT_GAP * state.scale) : 0), width, height };
  const now = state.win.getBounds();
  if (['x', 'y', 'width', 'height'].every(k => Math.abs(now[k] - target[k]) < 2)) return;
  state.win.setResizable(true);
  state.win.setBounds(target);
  state.win.setResizable(false);
}

function catchMouse(on) {
  if (!alive() || on === state.catching) return;
  state.catching = on;
  state.win.setIgnoreMouseEvents(!on);
}

// Every 25 ms: tell the page where the cursor is and switch passthrough by the island rect.
function trackPointer() {
  if (!alive() || !state.win.isVisible()) return;
  const c = screen.getCursorScreenPoint();
  const b = state.win.getBounds();
  const x = (c.x - b.x) / state.scale, y = (c.y - b.y) / state.scale;
  const inWindow = c.x >= b.x && c.x < b.x + b.width && c.y >= b.y && c.y < b.y + b.height;
  const r = state.hitRect;
  catchMouse(Boolean(r && inWindow && x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height));
  const key = `${Math.round(x)},${Math.round(y)},${inWindow}`;
  if (key === state.lastPointer) return;
  state.lastPointer = key;
  state.win.webContents.send('island:pointer', { x, y, inside: inWindow });
}

function applyVisibility() {
  if (!alive()) return;
  const hide = state.tucked || (state.fullscreenApp && state.prefs.gameMode);
  if (hide && state.win.isVisible()) state.win.hide();
  if (!hide && !state.win.isVisible()) { state.win.showInactive(); state.win.setAlwaysOnTop(true, 'screen-saver'); }
}

const setTucked = on => { state.tucked = Boolean(on); applyVisibility(); };
const setFullscreenApp = on => { state.fullscreenApp = Boolean(on); applyVisibility(); };

function send(channel, data) {
  if (!alive()) return;
  if (channel === 'island:command' && state.tucked) setTucked(false); // opening brings a tucked island back
  state.win.webContents.send(channel, data);
}

// JPEG (base64) of the island's screen, longest side at most 1568 px; the island is invisible for the shot.
async function captureScreen() {
  const d = display();
  const k = Math.min(1, 1568 / Math.max(d.size.width, d.size.height));
  if (alive()) { state.win.setOpacity(0); await new Promise(r => setTimeout(r, 150)); }
  try {
    const shots = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: Math.round(d.size.width * k), height: Math.round(d.size.height * k) } });
    const shot = shots.find(s => s.display_id === String(d.id)) || shots[0];
    if (!shot) throw new Error('No screen to capture');
    return shot.thumbnail.toJPEG(80).toString('base64');
  } finally {
    if (alive()) state.win.setOpacity(1);
  }
}

function createIslandWindow({ root, icon }) {
  state.win = new BrowserWindow({
    ...BASE,
    icon,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    webPreferences: { preload: path.join(root, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false }
  });
  state.win.setAlwaysOnTop(true, 'screen-saver');
  state.win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  state.win.setIgnoreMouseEvents(true);
  place();
  state.win.loadFile(path.join(root, 'island.html'));
  state.win.webContents.on('did-finish-load', () => state.win.webContents.setZoomFactor(state.scale));
  state.win.webContents.on('zoom-changed', () => state.win.webContents.setZoomFactor(state.scale)); // no Ctrl+wheel zoom
  state.win.once('ready-to-show', () => state.win.showInactive());
  state.win.on('closed', () => { state.win = null; });

  const timer = setInterval(trackPointer, 25);
  for (const ev of ['display-metrics-changed', 'display-added', 'display-removed']) screen.on(ev, place);
  const keepPlaced = setInterval(place, 5000);

  ipcMain.on('island:hit-rect', (_e, r) => {
    state.hitRect = r && ['x', 'y', 'width', 'height'].every(k => Number.isFinite(r[k])) ? r : null;
  });
  ipcMain.on('island:scale', (_e, value) => {
    const s = Number.isFinite(Number(value)) ? Math.round(Math.min(1.5, Math.max(0.75, Number(value))) * 100) / 100 : 1;
    if (s === state.scale) return;
    state.scale = s;
    place();
    if (alive()) state.win.webContents.setZoomFactor(s);
  });
  ipcMain.on('island:style', (_e, value) => { state.floating = value === 'floating'; place(); });
  ipcMain.on('island:focus', () => { if (alive()) state.win.focus(); });
  ipcMain.on('island:tuck', () => setTucked(true));
  ipcMain.handle('island:window-get', () => {
    const main = screen.getPrimaryDisplay().id;
    return {
      displays: screen.getAllDisplays().map((d, i) => ({ id: d.id, name: `Screen ${i + 1}${d.id === main ? ' (main)' : ''}` })),
      displayId: display().id,
      gameMode: state.prefs.gameMode
    };
  });
  ipcMain.handle('island:window-set', (_e, p = {}) => {
    if (screen.getAllDisplays().some(d => d.id === p.displayId)) { state.prefs.displayId = p.displayId; place(); }
    if (typeof p.gameMode === 'boolean') { state.prefs.gameMode = p.gameMode; applyVisibility(); }
    savePrefs();
    return { ok: true };
  });

  return {
    get win() { return state.win; },
    send, place, captureScreen, setFullscreenApp,
    setTucked, toggleTucked: () => setTucked(!state.tucked),
    stop: () => { clearInterval(timer); clearInterval(keepPlaced); }
  };
}

module.exports = { createIslandWindow };
