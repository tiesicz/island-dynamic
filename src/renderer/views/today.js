(function todayView() {
  'use strict';

  let weather = null, config = {}, next = null, note = '', clips = [], files = [];
  let copiedAt = 0, configError = '';

  const WEATHER = [[0, '☀', 'Clear'], [3, '⛅', 'Cloudy'], [48, '🌫', 'Fog'], [57, '🌦', 'Drizzle'], [67, '🌧', 'Rain'], [77, '❄', 'Snow'], [82, '🌧', 'Showers'], [86, '🌨', 'Snow showers'], [99, '⛈', 'Storm']];
  const weatherInfo = code => WEATHER.find(([max]) => code <= max) || WEATHER[0];

  function apply(s) {
    if (!s) return;
    weather = s.weather || null;
    config = { city: s.city, calendarUrl: s.calendarUrl };
    next = s.next || null;
    note = s.note || '';
    clips = s.clips || [];
    files = s.shelf || [];
  }
  async function refresh() { try { apply(await window.robo.todayGet()); } catch {} }

  function card(x, y, w, h, title) {
    box(x, y, w, h, 12, '#0e130e');
    ui.label(title, x + 12, y + 16);
  }

  function draw(content) {
    const { x, y, width, height } = content;
    const gap = 10, colW = (width - gap * 2) / 3;

    // Column 1: time, weather, next event
    const now = new Date();
    text(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), x, y + 30, 30, '#fff', 600);
    const sys = window.roboSystem?.() || {};
    const extra = [sys.stats?.wifi ? `Wi-Fi ${sys.stats.wifi.ssid}${sys.stats.wifi.signal != null ? ' ' + sys.stats.wifi.signal + '%' : ''}` : '', sys.battery && sys.battery.level < 100 ? `${sys.battery.charging ? '⚡' : '▮'} ${sys.battery.level}%` : ''].filter(Boolean).join(' · ');
    text(now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }) + (extra ? ' · ' + extra : ''), x, y + 50, 10, ui.C.dim, 500, 'left', colW + 30);
    const wb = { x, y: y + 62, width: colW, height: 50 };
    card(wb.x, wb.y, wb.width, wb.height, 'WEATHER');
    if (weather) {
      const [, icon, label] = weatherInfo(weather.code);
      text(`${icon} ${weather.temp}°  ${label}`, wb.x + 12, wb.y + 38, 12, '#fff', 600, 'left', colW - 24);
    } else {
      text(config.city ? 'Unavailable' : 'Click to set your city', wb.x + 12, wb.y + 38, 10, ui.C.faint);
    }
    hit['t-weather'] = wb;
    const eb = { x, y: y + 120, width: colW, height: height - 120 };
    card(eb.x, eb.y, eb.width, eb.height, 'NEXT');
    if (next) {
      const when = next.allDay ? 'Today' : new Date(next.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      text(when, eb.x + 12, eb.y + 36, 11, ui.C.accent, 600);
      text(next.title || '(no title)', eb.x + 12, eb.y + 54, 11, '#fff', 500, 'left', colW - 24);
    } else {
      text(configError || (config.calendarUrl ? 'Nothing in the next 24h' : 'Click to add an iCal link'), eb.x + 12, eb.y + 40, 10, ui.C.faint, 400, 'left', colW - 24);
    }
    hit['t-calendar'] = eb;

    // Column 2: note
    const nx = x + colW + gap;
    const nb = { x: nx, y, width: colW, height };
    card(nb.x, nb.y, nb.width, nb.height, 'NOTE');
    const lines = ui.wrap(note || 'Click to write a quick note…', colW - 24, 11);
    lines.slice(0, Math.floor((height - 30) / 15)).forEach((line, i) => text(line, nx + 12, y + 36 + i * 15, 11, note ? ui.C.text : ui.C.faint));
    hit['t-note'] = nb;

    // Column 3: clipboard + tray
    const cx = nx + colW + gap;
    const clipH = Math.round(height * 0.55);
    card(cx, y, colW, clipH, Date.now() - copiedAt < 1200 ? 'COPIED ✓' : 'CLIPBOARD');
    if (!clips.length) text('Copy text and it shows here', cx + 12, y + 38, 10, ui.C.faint, 400, 'left', colW - 24);
    clips.slice(0, 4).forEach((clip, i) => {
      const b = { x: cx + 6, y: y + 24 + i * 22, width: colW - 12, height: 20 };
      if (inside(pointer.x, pointer.y, b)) box(b.x, b.y, b.width, b.height, 6, '#1a221a');
      text(clip.replace(/\s+/g, ' '), b.x + 6, b.y + 14, 10, ui.C.text, 400, 'left', b.width - 30);
      hit['t-clip:' + i] = b;
      const xb = { x: b.x + b.width - 18, y: b.y, width: 16, height: 20 };
      text('×', xb.x + 8, xb.y + 14, 12, ui.C.dim, 600, 'center');
      hit['t-unclip:' + i] = xb;
    });
    if (clips.length) { const cb = { x: cx + colW - 46, y: y + 4, width: 40, height: 18 }; text('Clear', cb.x + 20, cb.y + 13, 9, ui.C.dim, 600, 'center'); hit['t-clips-clear'] = cb; }
    const ty = y + clipH + gap, th = height - clipH - gap;
    card(cx, ty, colW, th, 'FILE TRAY');
    const ab = { x: cx + colW - (files.length ? 82 : 46), y: ty + 4, width: 40, height: 18 };
    text('+ Add', ab.x + 20, ab.y + 13, 9, ui.C.accent, 700, 'center'); hit['t-shelf-add'] = ab;
    if (files.length) { const cb = { x: cx + colW - 46, y: ty + 4, width: 40, height: 18 }; text('Clear', cb.x + 20, cb.y + 13, 9, ui.C.dim, 600, 'center'); hit['t-shelf-clear'] = cb; }
    if (!files.length) text('Drop files on the island', cx + 12, ty + 38, 10, ui.C.faint, 400, 'left', colW - 24);
    files.slice(0, Math.max(1, Math.floor((th - 26) / 20))).forEach((f, i) => {
      const b = { x: cx + 6, y: ty + 22 + i * 20, width: colW - 30, height: 18 };
      if (inside(pointer.x, pointer.y, b)) box(b.x, b.y, b.width, b.height, 6, '#1a221a');
      text(f.name, b.x + 6, b.y + 13, 10, ui.C.text, 400, 'left', b.width - 12);
      hit['t-file:' + i] = b;
      const xb = { x: cx + colW - 22, y: b.y, width: 16, height: 18 };
      text('×', xb.x + 8, xb.y + 13, 12, ui.C.dim, 600, 'center');
      hit['t-unfile:' + i] = xb;
    });
  }

  async function click(x, y) {
    const t = window.robo;
    if (inside(x, y, hit['t-weather'])) {
      const city = await window.__roboAsk({ ...hit['t-weather'], height: 30, y: hit['t-weather'].y + 18 }, config.city || '', { placeholder: 'City, e.g. Berlin' });
      if (city != null) apply(await t.todayConfig({ city }));
      return true;
    }
    if (inside(x, y, hit['t-calendar'])) {
      configError = '';
      const b = hit['t-calendar'];
      const url = await window.__roboAsk({ x: b.x, y: b.y + 22, width: b.width, height: 30 }, config.calendarUrl || '', { placeholder: 'https:// or webcal:// iCal link' });
      if (url != null) { const r = await t.todayConfig({ calendarUrl: url }); if (r.ok) apply(r); else configError = r.error; }
      return true;
    }
    if (inside(x, y, hit['t-note'])) {
      const b = hit['t-note'];
      const value = await window.__roboAsk({ x: b.x + 6, y: b.y + 22, width: b.width - 12, height: 30 }, note, { placeholder: 'Quick note…' });
      if (value != null) { note = value; await t.todayNote(value); }
      return true;
    }
    if (inside(x, y, hit['t-clips-clear'])) { clips = await t.clipsClear(); return true; }
    if (inside(x, y, hit['t-shelf-clear'])) { files = await t.shelfClear(); return true; }
    if (inside(x, y, hit['t-shelf-add'])) { files = await t.shelfPick(); return true; }
    const unclip = ui.hitTest(x, y, 't-unclip:');
    if (unclip != null) { clips = await t.clipRemove(Number(unclip)); return true; }
    const clip = ui.hitTest(x, y, 't-clip:');
    if (clip != null) { await t.clipCopy(Number(clip)); copiedAt = Date.now(); return true; }
    const un = ui.hitTest(x, y, 't-unfile:');
    if (un != null) { files = await t.shelfRemove(files[Number(un)].path); return true; }
    const file = ui.hitTest(x, y, 't-file:');
    if (file != null) { await t.shelfOpen(files[Number(file)].path); return true; }
    return false;
  }

  // Files dropped anywhere on the island go to the tray.
  addEventListener('dragover', event => event.preventDefault());
  addEventListener('drop', async event => {
    event.preventDefault();
    const paths = [...(event.dataTransfer?.files || [])].map(f => window.robo.pathForFile?.(f)).filter(Boolean);
    if (!paths.length) return;
    files = await window.robo.shelfAdd(paths);
    window.roboViews.open('today');
  });

  window.robo.onToday?.(() => refresh());
  window.roboToday = () => ({ weather, next, weatherInfo });
  refresh();
  setInterval(refresh, 15 * 60000);

  let timer = null;
  window.roboViews.register('today', {
    height: 270, draw, click,
    enter() {
      refresh();
      clearInterval(timer);
      timer = setInterval(() => { if (window.roboViews.current() === 'today') window.robo.clipsGet().then(c => { clips = c || clips; }); else clearInterval(timer); }, 2000);
    }
  });
})();
