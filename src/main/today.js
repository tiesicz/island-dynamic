'use strict';

// Backend of the Today view: weather (Open-Meteo), next calendar event (iCal link), note, clipboard history, file shelf.
const { app, ipcMain, shell, clipboard } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const STORE = path.join(app.getPath('userData'), 'today.json');
const DAY = 86400000;

let store = { city: '', calendarUrl: '', note: '', shelf: [] };
try { store = { ...store, ...JSON.parse(fs.readFileSync(STORE, 'utf8')) }; } catch {}
store.shelf = store.shelf.filter(p => typeof p === 'string' && fs.existsSync(p));
const save = () => { try { fs.writeFileSync(STORE, JSON.stringify(store, null, 2)); } catch {} };

let clips = []; // memory only: copied passwords must never be written to disk

// ---- iCal ----------------------------------------------------------------------

// "20261211T090000Z" | "20261211T090000" (local) | "20261211" (all day) -> ms
function icalTime(value) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(String(value).trim());
  if (!m) return null;
  const [, y, mo, d, h = 0, mi = 0, s = 0, z] = m;
  return z ? Date.UTC(+y, mo - 1, +d, +h, +mi, +s) : new Date(+y, mo - 1, +d, +h, +mi, +s).getTime();
}

function parseIcal(text) {
  const lines = String(text).replace(/\r?\n[ \t]/g, '').split(/\r?\n/); // unfold continuation lines
  const events = [];
  let ev = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { ev = { exdates: [] }; continue; }
    if (line === 'END:VEVENT') { if (ev?.start) events.push(ev); ev = null; continue; }
    if (!ev) continue;
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const [name, ...params] = line.slice(0, colon).split(';');
    const value = line.slice(colon + 1);
    if (name === 'SUMMARY') ev.title = value.replace(/\\([,;\\])/g, '$1').replace(/\\n/gi, ' ');
    else if (name === 'DTSTART') { ev.start = icalTime(value); ev.allDay = params.includes('VALUE=DATE') || value.length === 8; }
    else if (name === 'DTEND') ev.end = icalTime(value);
    else if (name === 'RRULE') ev.rule = Object.fromEntries(value.split(';').map(p => p.split('=')));
    else if (name === 'EXDATE') ev.exdates.push(...value.split(',').map(icalTime));
  }
  return events;
}

// Start times of `ev` that fall in [from, to). Supports DAILY / WEEKLY (BYDAY) / MONTHLY / YEARLY with INTERVAL, COUNT, UNTIL.
function occurrences(ev, from, to) {
  const length = (ev.end || ev.start + (ev.allDay ? DAY : 3600000)) - ev.start;
  const hits = t => t + length > from && t < to && !ev.exdates.includes(t);
  if (!ev.rule) return hits(ev.start) ? [ev.start] : [];
  const r = ev.rule;
  const every = Math.max(1, Number(r.INTERVAL) || 1);
  const until = r.UNTIL ? icalTime(r.UNTIL) : Infinity;
  const count = Number(r.COUNT) || Infinity;
  const days = r.BYDAY ? r.BYDAY.split(',').map(d => ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'].indexOf(d.slice(-2))) : null;
  const out = [];
  let n = 0;
  const base = new Date(ev.start);
  // Without COUNT, jump close to `from` instead of walking from the first occurrence.
  let first = 0;
  if (count === Infinity && from > ev.start) {
    const gap = from - ev.start;
    if (r.FREQ === 'DAILY') first = Math.max(0, Math.floor(gap / (every * DAY)) - 1);
    if (r.FREQ === 'WEEKLY') first = Math.max(0, Math.floor(gap / (7 * every * DAY)) - 1) * 7 * every;
    if (r.FREQ === 'MONTHLY') first = Math.max(0, Math.floor(gap / (31 * every * DAY)) - 1);
    if (r.FREQ === 'YEARLY') first = Math.max(0, Math.floor(gap / (366 * every * DAY)) - 1);
  }
  for (let i = first; i < first + 2000 && n < count; i++) {
    const d = new Date(base);
    if (r.FREQ === 'DAILY') d.setDate(base.getDate() + i * every);
    else if (r.FREQ === 'WEEKLY') d.setDate(base.getDate() + i);  // walk day by day, filter below
    else if (r.FREQ === 'MONTHLY') d.setMonth(base.getMonth() + i * every);
    else if (r.FREQ === 'YEARLY') d.setFullYear(base.getFullYear() + i * every);
    else break;
    const t = d.getTime();
    if (t > until || t >= to) break;
    if (r.FREQ === 'WEEKLY') {
      const week = Math.floor(i / 7);
      if (week % every) continue;
      if (days ? !days.includes(d.getDay()) : d.getDay() !== base.getDay()) continue;
    }
    n++;
    if (hits(t)) out.push(t);
  }
  return out;
}

function nextEvent(events, now = Date.now()) {
  let best = null;
  for (const ev of events) {
    for (const start of occurrences(ev, now, now + DAY)) {
      if (!best || start < best.start) best = { title: ev.title || '', start, allDay: ev.allDay };
    }
  }
  return best;
}

let calendar = { at: 0, events: [] };
async function upcoming() {
  if (!store.calendarUrl) return null;
  if (Date.now() - calendar.at > 10 * 60000) {
    try {
      const res = await fetch(store.calendarUrl, { signal: AbortSignal.timeout(10000) });
      if (res.ok) calendar = { at: Date.now(), events: parseIcal(await res.text()) };
    } catch {}
  }
  return nextEvent(calendar.events);
}

// ---- Weather -------------------------------------------------------------------

let weather = { at: 0, city: '', value: null };
async function currentWeather() {
  if (!store.city) return null;
  if (weather.city === store.city && Date.now() - weather.at < 15 * 60000) return weather.value;
  try {
    const geo = new URL('https://geocoding-api.open-meteo.com/v1/search');
    geo.search = new URLSearchParams({ name: store.city, count: '1' });
    const place = (await (await fetch(geo, { signal: AbortSignal.timeout(8000) })).json()).results?.[0];
    if (!place) return null;
    const fc = new URL('https://api.open-meteo.com/v1/forecast');
    fc.search = new URLSearchParams({ latitude: place.latitude, longitude: place.longitude, current: 'temperature_2m,weather_code' });
    const now = (await (await fetch(fc, { signal: AbortSignal.timeout(8000) })).json()).current;
    weather = { at: Date.now(), city: store.city, value: { place: place.name, temp: Math.round(now.temperature_2m), code: now.weather_code } };
    return weather.value;
  } catch { return null; }
}

// ---- Clipboard watcher (child process: reading the clipboard can block the main process) ----

let watcher = null, stopped = false;
function watchClipboard() {
  if (watcher || stopped) return;
  const script = path.join(__dirname, 'clipboard-watch.ps1').replace('app.asar', 'app.asar.unpacked');
  watcher = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-File', script], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  let pending = '';
  watcher.stdout.setEncoding('utf8');
  watcher.stdout.on('data', chunk => {
    const parts = (pending + chunk).split('\n');
    pending = parts.pop();
    for (const line of parts) {
      try {
        const t = JSON.parse(line).text;
        if (t) clips = [t, ...clips.filter(c => c !== t)].slice(0, 20);
      } catch {}
    }
  });
  watcher.on('exit', () => { watcher = null; if (!stopped) setTimeout(watchClipboard, 5000); });
  watcher.on('error', () => {});
}

// ---- IPC -------------------------------------------------------------------------

const shelfView = () => store.shelf.map(p => ({ path: p, name: path.basename(p) }));
function addToShelf(file) {
  if (!store.shelf.includes(file)) store.shelf = [file, ...store.shelf].slice(0, 24);
  save();
  for (const w of require('electron').BrowserWindow.getAllWindows()) w.webContents.send('today:changed');
}

async function state() {
  const [w, next] = await Promise.all([currentWeather(), upcoming()]);
  return { city: store.city, calendarUrl: store.calendarUrl, weather: w, next, note: store.note, clips, shelf: shelfView() };
}

function setupTodayIPC() {
  watchClipboard();
  ipcMain.handle('today:get', () => state());
  ipcMain.handle('today:config', async (_e, p = {}) => {
    if (typeof p.city === 'string') store.city = p.city.trim().slice(0, 80);
    if (typeof p.calendarUrl === 'string') {
      const url = p.calendarUrl.trim().replace(/^webcal:/i, 'https:');
      if (url && !/^https:\/\//i.test(url)) return { ok: false, error: 'Use an https:// or webcal:// link' };
      store.calendarUrl = url;
      calendar = { at: 0, events: [] };
    }
    save();
    return { ok: true, ...(await state()) };
  });
  ipcMain.handle('today:note', (_e, value) => { store.note = String(value ?? '').slice(0, 10000); save(); return { ok: true }; });
  ipcMain.handle('today:clips', () => clips);
  ipcMain.handle('today:clipboard-watch', (_e, on) => {
    stopped = !on;
    if (on) watchClipboard(); else { try { watcher?.kill(); } catch {} clips = []; }
    return { ok: true };
  });
  ipcMain.handle('today:clip-copy', (_e, i) => { if (clips[i] != null) clipboard.writeText(clips[i]); return { ok: true }; });
  ipcMain.handle('today:shelf-add', (_e, paths) => {
    for (const p of (Array.isArray(paths) ? paths : []).slice(0, 20)) {
      if (typeof p === 'string' && path.isAbsolute(p) && fs.existsSync(p) && !store.shelf.includes(p)) store.shelf.unshift(p);
    }
    store.shelf = store.shelf.slice(0, 24);
    save();
    return shelfView();
  });
  ipcMain.handle('today:clip-remove', (_e, i) => { if (Number.isInteger(i)) clips.splice(i, 1); return clips; });
  ipcMain.handle('today:clips-clear', () => { clips = []; return clips; });
  ipcMain.handle('today:shelf-clear', () => { store.shelf = []; save(); return shelfView(); });
  ipcMain.handle('today:shelf-pick', async () => {
    const { dialog } = require('electron');
    const r = await dialog.showOpenDialog({ properties: ['openFile', 'multiSelections'] });
    for (const p of r.canceled ? [] : r.filePaths.slice(0, 20)) if (!store.shelf.includes(p)) store.shelf.unshift(p);
    store.shelf = store.shelf.slice(0, 24);
    save();
    return shelfView();
  });
  ipcMain.handle('today:shelf-remove', (_e, p) => { store.shelf = store.shelf.filter(x => x !== p); save(); return shelfView(); });
  ipcMain.handle('today:shelf-open', async (_e, p) => {
    if (!store.shelf.includes(p)) return { ok: false, error: 'Not on the shelf' };
    const problem = await shell.openPath(p);
    return problem ? { ok: false, error: problem } : { ok: true };
  });
}

function stopToday() { stopped = true; try { watcher?.kill(); } catch {} }

module.exports = { setupTodayIPC, stopToday, addToShelf, _test: { parseIcal, occurrences, nextEvent, icalTime } };
