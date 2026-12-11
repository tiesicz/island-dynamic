// Island Dynamic shell: one canvas with an island that rests, peeks and opens, plus a registry for app views.
// Globals used by views and ui-kit: canvas, ctx, hit, pointer, soundEnabled, inside, box, text, monoText, sound, drawRobo.
'use strict';

const canvas = document.getElementById('island');
const ctx = canvas.getContext('2d');
const FONT = 'Inter, "Segoe UI", sans-serif';
const MONO = '"JetBrains Mono", Consolas, monospace';

let hit = {};                                   // clickable rects drawn this frame, by key
let pointer = { x: -999, y: -999, known: false };
let soundEnabled = localStorage.getItem('robo:sound') !== 'off';

// ---- Drawing primitives ------------------------------------------------------

function inside(x, y, r) {
  return Boolean(r) && x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;
}

function box(x, y, w, h, r, fill) {
  if (!(w > 0 && h > 0)) return;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
  ctx.fillStyle = fill;
  ctx.fill();
}

// Draws one line; translated via i18n; cut with … when maxWidth is given.
function text(value, x, y, size = 12, color = '#fff', weight = 400, align = 'left', maxWidth = null, family = FONT) {
  let s = String(value ?? '');
  if (window.__roboT) s = window.__roboT(s);
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  if (maxWidth && ctx.measureText(s).width > maxWidth) {
    let lo = 0, hi = s.length;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (ctx.measureText(s.slice(0, mid) + '…').width <= maxWidth) lo = mid; else hi = mid - 1;
    }
    s = s.slice(0, lo) + '…';
  }
  ctx.fillText(s, x, y);
}

function monoText(value, x, y, size = 12, color = '#fff', weight = 500) {
  text(value, x, y, size, color, weight, 'left', null, MONO);
}

// ---- Sound -------------------------------------------------------------------

let audio = null;
const SOUNDS = {
  intro: [[440, 660, 0.14, 0], [660, 880, 0.12, 0.09]],
  open: [[392, 587, 0.1, 0]],
  close: [[587, 392, 0.1, 0]],
  click: [[700, 520, 0.05, 0]]
};
function sound(name) {
  if (!soundEnabled || !SOUNDS[name]) return;
  try {
    audio = audio || new AudioContext();
    for (const [f0, f1, len, wait] of SOUNDS[name]) {
      const t = audio.currentTime + wait;
      const osc = audio.createOscillator(), amp = audio.createGain();
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + len);
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.linearRampToValueAtTime(0.016, t + 0.012);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + len);
      osc.connect(amp).connect(audio.destination);
      osc.start(t);
      osc.stop(t + len + 0.03);
    }
  } catch {}
}

// ---- Robo --------------------------------------------------------------------

let blinkAt = performance.now() + 3000;
function eyeState() {
  const status = window.__roboEyes?.();
  const look = window.__roboLook?.() || {};
  const now = performance.now();
  if (now > blinkAt + 140) blinkAt = now + 2500 + Math.random() * 3500;
  const blinking = now > blinkAt;
  let alpha = 1;
  if (status?.blink) alpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(now / 180));
  return { color: status?.color || look.eye || '#ffffff', alpha, mood: blinking ? 'blink' : (window.__roboFx?.()?.mood || '') };
}

// Two eyes centred on (cx, cy). Base eye: 6 x 10 px capsule.
function drawEyes(cx, cy, scale, gap = 9) {
  const { color, alpha, mood } = eyeState();
  const lookX = pointer.known ? Math.max(-1, Math.min(1, (pointer.x - cx) / 300)) * 1.6 * scale : 0;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 8 * scale;
  ctx.lineWidth = 2.2 * scale;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const x = cx + side * gap * scale + lookX;
    ctx.beginPath();
    if (mood === 'blink') { ctx.moveTo(x - 3 * scale, cy); ctx.lineTo(x + 3 * scale, cy); ctx.stroke(); continue; }
    if (mood === 'happy') { ctx.arc(x, cy + 2 * scale, 3.5 * scale, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); continue; }
    const h = (mood === 'focus' ? 6 : 10) * scale;
    ctx.roundRect(x - 3 * scale, cy - h / 2, 6 * scale, h, 3 * scale);
    ctx.fill();
  }
  ctx.restore();
}

// Robo's head (a rounded square with a face screen and antenna) centred on (cx, cy), about d px tall.
function drawRobo(cx, cy, d) {
  const fx = window.__roboFx?.() || {};
  const s = d / 64;
  const status = window.__roboEyes?.();
  ctx.save();
  ctx.translate(cx, cy + (fx.dy || 0) * s);
  ctx.scale(s * (fx.sx ?? 1), s * (fx.sy ?? 1));
  ctx.strokeStyle = '#cfd8cc';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(0, -31); ctx.stroke();
  ctx.save();
  ctx.fillStyle = status?.color || '#c6e994';
  ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 10;
  ctx.beginPath(); ctx.arc(0, -34, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  const shell = ctx.createLinearGradient(0, -24, 0, 26);
  shell.addColorStop(0, '#f4f7f2'); shell.addColorStop(1, '#c4cfc1');
  ctx.beginPath(); ctx.roundRect(-30, -24, 60, 50, 18); ctx.fillStyle = shell; ctx.fill();
  ctx.beginPath(); ctx.roundRect(-23, -15, 46, 31, 11); ctx.fillStyle = '#0d1110'; ctx.fill();
  ctx.restore();
  drawEyes(cx, cy + (fx.dy || 0) * s + 0.5 * s, s * 1.15, 8.5);
}

// ---- Island state --------------------------------------------------------------

const SIZE = { restW: 116, restH: 32, peekW: 300, peekH: 36, openW: 600, homeH: 262, top: 46, side: 24, bottom: 22, tabs: 44 };
const LEAVE_MS = { home: 400, view: 1100 };
let pinned = localStorage.getItem('robo:pinned') === 'on';
let resizing = null; // { sx, s0 } while the corner grip is dragged
const PEEK_TO_OPEN_MS = 300;

const views = {};
let phase = 'boot';          // boot | rest | peek | open
let view = 'home';
const bootAt = performance.now();
const shape = { w: 18, h: 4, r: 2, vw: 0, vh: 0, vr: 0 };
let island = { x: 0, y: 0, width: 0, height: 0 };
let overSince = null, leftSince = null, peekUntil = 0;

// Bottom tab bar, in Ctrl+Alt+1..7 order. Settings opens its own window (gear, top right).
const APPS = [
  ['home', '⌂', 'Home'], ['media', '♫', 'Music'], ['chat', '✦', 'Chat'], ['today', '◷', 'Today'], ['focus', '◔', 'Focus'],
  ['project', '⌘', 'Project'], ['monitor', '◉', 'AI Monitor'], ['ai-settings', '◈', 'AI Setup']
];

function viewHeight() {
  if (view === 'home') return SIZE.homeH + ((window.roboLinks?.get() || []).length ? 30 : 0) + (Math.ceil(Math.max(1, homeCards().length + (editing && homeCards().length < 6 ? 1 : 0)) / 3) - 1) * 76;
  const h = views[view]?.height;
  return (typeof h === 'function' ? h() : (h || 196)) + SIZE.tabs;
}

function goal() {
  if (phase === 'open') return { w: SIZE.openW, h: viewHeight(), r: 34 };
  if (phase === 'peek') return { w: SIZE.peekW, h: SIZE.peekH, r: SIZE.peekH / 2 };
  const rest = window.__roboRestSize?.('rest', { width: SIZE.restW }) || {};
  return { w: rest.width || SIZE.restW, h: SIZE.restH, r: SIZE.restH / 2 };
}

function setPhase(next) {
  if (next === phase) return;
  const grow = next === 'open' || (next === 'peek' && phase === 'rest');
  if (next === 'open' || phase === 'open') sound(grow ? 'open' : 'close');
  phase = next;
}

let viewAt = 0;            // when the current view opened, for the slide-in
const ripples = [];        // click ripples { x, y, at }
let tabPillX = null;       // sliding highlight under the active tab
function openView(name) {
  closeAsk();
  if (name !== view || phase !== 'open') viewAt = performance.now();
  view = name;
  try { views[name]?.enter?.(); } catch (err) { console.error(err); }
  overSince = leftSince = null;
  setPhase('open');
}

function collapse() {
  editing = false; picker = false; dragCard = null;
  closeAsk();
  view = 'home';
  setPhase('rest');
}

window.roboViews = {
  register(name, def) { views[name] = def; },
  open: openView,
  current: () => view,
  ready: () => phase !== 'boot'
};
window.__roboPeek = (ms = 2000) => { if (phase !== 'boot' && phase !== 'open') peekUntil = performance.now() + ms; };

// Spring toward the goal size; slightly bouncy when growing, no overshoot when shrinking.
function stepShape(dt) {
  const g = goal();
  const growing = g.w * g.h > shape.w * shape.h;
  const k = 230, c = 2 * Math.sqrt(k) * (growing ? 0.78 : 1);
  const n = Math.ceil(dt / (1 / 240)), h = dt / n;
  for (let i = 0; i < n; i++) {
    for (const [p, v, target] of [['w', 'vw', g.w], ['h', 'vh', g.h], ['r', 'vr', g.r]]) {
      shape[v] += (-k * (shape[p] - target) - c * shape[v]) * h;
      shape[p] += shape[v] * h;
    }
  }
}

// ---- Text input overlay --------------------------------------------------------

const askEl = document.getElementById('ask');
let askDone = null;
function closeAsk() { askDone?.(null); }

// Puts a real <input> over `bounds`; resolves with the text, or null on Escape / click away.
window.__roboAsk = (bounds, initial = '', { secret = false, placeholder = '' } = {}) => {
  closeAsk();
  return new Promise(resolve => {
    askEl.type = secret ? 'password' : 'text';
    askEl.value = initial || '';
    askEl.placeholder = placeholder;
    Object.assign(askEl.style, { display: 'block', left: `${bounds.x}px`, top: `${bounds.y}px`, width: `${bounds.width}px`, height: `${bounds.height}px` });
    askDone = value => {
      askDone = null;
      askEl.style.display = 'none';
      askEl.blur();
      resolve(value);
    };
    window.robo.focusIsland?.();
    setTimeout(() => { askEl.focus(); askEl.select(); }, 30);
  });
};
askEl.addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Enter') { e.preventDefault(); askDone?.(askEl.value); }
  if (e.key === 'Escape') { e.preventDefault(); askDone?.(null); }
});
askEl.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== askEl) askDone?.(null); }, 120));

// ---- Island drawing --------------------------------------------------------------

// Attached: flush with the screen top, with small inward-curved shoulders. Floating: plain rounded pill.
function islandPath(x, w, h, r) {
  ctx.beginPath();
  if (localStorage.getItem('robo:style') === 'floating') { ctx.roundRect(x, 0, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); return; }
  const s = Math.max(0, Math.min(10, h / 3, w / 8));
  r = Math.max(0, Math.min(r, w / 2, h - s));
  ctx.moveTo(x - s, 0);
  ctx.arc(x - s, s, s, -Math.PI / 2, 0);
  ctx.lineTo(x, h - r);
  ctx.arcTo(x, h, x + r, h, r);
  ctx.lineTo(x + w - r, h);
  ctx.arcTo(x + w, h, x + w, h - r, r);
  ctx.lineTo(x + w, s);
  ctx.arc(x + w + s, s, s, Math.PI, Math.PI * 1.5);
  ctx.closePath();
}

const pref = (k, d) => localStorage.getItem('robo:' + k) ?? d;
const prefOn = (k, d = true) => pref(k, d ? 'on' : 'off') !== 'off';

// Top bar of the open island: status, date, Robo's eyes, live pill, settings.
function topBar(x, w) {
  const sys = window.roboSystem?.() || {};
  const bits = [];
  if (sys.stats?.wifi) bits.push('◠ ' + sys.stats.wifi.ssid);
  if (sys.battery && sys.battery.level < 100) bits.push((sys.battery.charging ? '⚡' : '▮') + sys.battery.level + '%');
  const date = new Date().toLocaleDateString(window.__roboLang?.() === 'de' ? 'de-DE' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase();
  text([...bits, date].join('   '), x + 22, 23, 10, '#9aa596', 600, 'left', w / 2 - 70, MONO);
  drawEyes(x + w / 2, 18, 0.75);
  const status = window.__roboCompactStatus?.();
  if (status) {
    ctx.font = `600 10px ${FONT}`;
    const pw = Math.min(200, ctx.measureText(status.text).width + 22);
    box(x + w - 78 - pw, 8, pw, 20, 10, 'rgba(255,255,255,.08)');
    text(status.text, x + w - 78 - pw / 2, 22, 10, status.color || '#dce4da', 600, 'center', pw - 14);
  }
  text('⚙', x + w - 28, 23, 14, '#dce4d9', 600, 'center');
  // Pin: keeps the island open until unpinned.
  ctx.save();
  ctx.translate(x + w - 56, 18);
  ctx.strokeStyle = pinned ? '#c6e994' : '#8d978a'; ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(0, -2, 4, 0, Math.PI * 2); pinned ? ctx.fill() : ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, 8); ctx.stroke();
  ctx.restore();
  hit.pin = { x: x + w - 70, y: 2, width: 26, height: 30 };
  hit.settings = { x: x + w - 44, y: 2, width: 32, height: 30 };
}

// Bottom tab bar: one icon per app (label on the active one), volume slider on the right.
function tabBar(x, w, h) {
  const y = h - SIZE.tabs + 4;
  let tx = x + 18;
  for (const [id, icon, label] of APPS) {
    const active = view === id;
    ctx.font = `600 10px ${FONT}`;
    const tw = active ? 34 + ctx.measureText(t(label)).width : 30;
    const b = { x: tx, y, width: tw, height: 28 };
    if (active) {
      tabPillX = tabPillX == null ? tx : tabPillX + (tx - tabPillX) * 0.22;
      box(tabPillX, y, tw, 28, 14, 'rgba(255,255,255,.13)');
    } else if (inside(pointer.x, pointer.y, b)) box(tx, y, tw, 28, 14, 'rgba(255,255,255,.05)');
    text(icon, tx + 15, y + 19, 13, active ? '#fff' : '#aab4a7', 600, 'center');
    if (active) text(label, tx + 28, y + 18, 10, '#fff', 600);
    hit['tab:' + id] = b;
    tx += tw + 4;
  }
  const vol = window.roboVolume?.();
  if (vol && vol.level != null) {
    const sx = x + w - 120, sw = 70;
    box(sx, y + 12, sw, 4, 2, 'rgba(255,255,255,.18)');
    box(sx, y + 12, sw * vol.level / 100, 4, 2, vol.muted ? '#6a756a' : '#fff');
    box(sx + sw * vol.level / 100 - 5, y + 9, 10, 10, 5, '#fff');
    hit.volume = { x: sx - 4, y: y + 2, width: sw + 8, height: 24 };
    text(vol.muted ? '🔇' : '🔊', x + w - 34, y + 19, 12, '#dce4d9', 500, 'center');
    hit.mute = { x: x + w - 48, y, width: 28, height: 28 };
  }
}

function t(s) { return window.__roboT ? window.__roboT(s) : s; }

// A Home card with a title line and a round action button.
function homeCard(x, y, w, h, kind) {
  box(x, y, w, h, 16, 'rgba(255,255,255,.06)');
  const btn = (glyph, key) => {
    const b = { x: x + w - 42, y: y + h / 2 - 15, width: 30, height: 30 };
    box(b.x, b.y, 30, 30, 15, inside(pointer.x, pointer.y, b) ? '#fff' : 'rgba(255,255,255,.88)');
    text(glyph, b.x + 15, b.y + 20, 11, '#000', 700, 'center');
    hit[key] = b;
  };
  const two = (a, b2, color = '#fff') => {
    text(a, x + 16, y + h / 2 - 2, 15, color, 700, 'left', w - 66);
    text(b2, x + 16, y + h / 2 + 16, 10, '#9aa596', 500, 'left', w - 66);
  };
  if (kind === 'agents') {
    const s = (window.roboAgents?.().sessions || [])[0];
    const names = { busy: 'Working', waiting: 'Needs you', done: 'Done', error: 'Error', idle: 'Idle' };
    if (s) two(s.project, t(names[s.status] || s.status), s.status === 'waiting' ? '#ffb347' : '#fff');
    else two(t('Connect'), t('in Settings'));
    hit['card:agents'] = { x, y, width: w, height: h };
  } else if (kind === 'music') {
    const m = window.roboMedia?.state() || {};
    if (m.active) {
      window.roboMedia.drawCover(x + 12, y + h / 2 - 20, 40);
      text(m.title || '', x + 62, y + h / 2 - 2, 13, '#fff', 700, 'left', w - 112);
      text(t(m.playing ? 'Playing' : 'Paused'), x + 62, y + h / 2 + 15, 10, '#9aa596', 500, 'left', w - 112);
      btn(m.playing ? '❚❚' : '▶', 'card:music-toggle');
    } else two(t('Nothing playing'), t('Music'));
    hit['card:music'] = { x, y, width: w, height: h };
  } else if (kind === 'focus') {
    const f = window.roboFocus;
    two(f?.text() || '25:00', t(f?.running() ? 'Focus running' : 'Focus, ready'));
    btn(f?.running() ? '❚❚' : '▶', 'card:focus-toggle');
    hit['card:focus'] = { x, y, width: w, height: h };
  } else if (kind === 'weather') {
    const d = window.roboToday?.() || {};
    if (d.weather) { const [, icon, label] = d.weatherInfo(d.weather.code); two(`${icon} ${d.weather.temp}°`, `${d.weather.place} · ${t(label)}`); }
    else two(t('Weather'), t('Set a city in Settings'));
    hit['card:weather'] = { x, y, width: w, height: h };
  } else if (kind === 'system') {
    const st = window.roboSystem?.().stats;
    two(st ? `${st.cpu}% CPU` : 'CPU', st ? `RAM ${st.ram}%` : t('Loading…'));
    if (st) { box(x + 16, y + h - 12, w - 32, 3, 2, 'rgba(255,255,255,.12)'); box(x + 16, y + h - 12, (w - 32) * st.cpu / 100, 3, 2, st.cpu > 80 ? '#ff7b6b' : '#c6e994'); }
  } else if (kind === 'day') {
    const now = new Date(), frac = (now.getHours() * 60 + now.getMinutes()) / 1440;
    two(now.toLocaleDateString(window.__roboLang?.() === 'de' ? 'de-DE' : 'en-GB', { weekday: 'long' }), `${Math.round(frac * 100)}% ${t('of the day')}`);
    box(x + 16, y + h - 12, w - 32, 3, 2, 'rgba(255,255,255,.12)'); box(x + 16, y + h - 12, (w - 32) * frac, 3, 2, '#8fd3ff');
  } else if (kind === 'calendar') {
    const n = window.roboToday?.().next;
    if (n) two(n.allDay ? t('Today') : new Date(n.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), n.title);
    else two(t('No events'), t('Next 24 hours'));
    hit['card:calendar'] = { x, y, width: w, height: h };
  }
}

// Home: big clock plus widgets the user arranges (✎ = edit: drag to move, × to remove, + to add).
const HOME_KINDS = { agents: 'AI agents', music: 'Now playing', focus: 'Focus timer', weather: 'Weather', calendar: 'Next event', system: 'CPU & RAM', day: 'Day progress' };
let editing = false, picker = false, dragCard = null; // dragCard: { from, x, y }
function homeCards() {
  try { const a = JSON.parse(localStorage.getItem('robo:home-cards')); if (Array.isArray(a)) return a.filter(k => HOME_KINDS[k]).slice(0, 6); } catch {}
  return ['agents', 'music', 'focus'];
}
const saveCards = a => localStorage.setItem('robo:home-cards', JSON.stringify(a));
let cardSlots = [];

function drawHome(c) {
  const now = new Date();
  const clock = now.toLocaleTimeString(prefOn('clock24') ? 'de-DE' : 'en-US', { hour: '2-digit', minute: '2-digit', hour12: !prefOn('clock24') });
  text(clock, c.x + c.width / 2, c.y + 72, 76, '#fff', 700, 'center');
  // Seconds ring next to the clock: a quiet live effect.
  const sec = now.getSeconds() + now.getMilliseconds() / 1000;
  ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(c.x + c.width - 14, c.y + 46, 8, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#c6e994';
  ctx.beginPath(); ctx.arc(c.x + c.width - 14, c.y + 46, 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * sec / 60); ctx.stroke();

  const eb = { x: c.x, y: c.y + 30, width: editing ? 52 : 26, height: 24 };
  box(eb.x, eb.y, eb.width, 24, 12, editing ? '#c6e994' : inside(pointer.x, pointer.y, eb) ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.06)');
  text(editing ? t('Done') : '✎', eb.x + eb.width / 2, eb.y + 16, 11, editing ? '#10160d' : '#dce4da', 700, 'center');
  hit['home-edit'] = eb;

  const links = window.roboLinks?.get() || [];
  let y = c.y + 96;
  if (links.length) {
    let lx = c.x + c.width / 2 - links.length * 62;
    links.forEach((l, i) => {
      const b = { x: lx, y, width: 118, height: 22 };
      box(lx, y, 118, 22, 11, inside(pointer.x, pointer.y, b) ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.07)');
      text('↗ ' + l.name, lx + 59, y + 15, 10, '#dce4da', 600, 'center', 108);
      hit['link:' + i] = b;
      lx += 124;
    });
    y += 30;
  }
  const kinds = homeCards();
  const gap = 10, cw = (c.width - gap * 2) / 3, ch = 66;
  const slot = i => ({ x: c.x + (i % 3) * (cw + gap), y: y + Math.floor(i / 3) * (ch + 10), width: cw, height: ch });
  cardSlots = kinds.map((_, i) => slot(i));
  kinds.forEach((k, i) => {
    if (dragCard?.from === i) return;
    const r = slot(i);
    ctx.save();
    if (editing) { // wiggle like a phone home screen
      const a = Math.sin(performance.now() / 90 + i * 1.7) * 0.012;
      ctx.translate(r.x + cw / 2, r.y + ch / 2); ctx.rotate(a); ctx.translate(-(r.x + cw / 2), -(r.y + ch / 2));
    }
    homeCard(r.x, r.y, cw, ch, k);
    if (editing) {
      box(r.x + cw - 14, r.y - 6, 20, 20, 10, '#ff6b5e');
      text('×', r.x + cw - 4, r.y + 8, 13, '#fff', 700, 'center');
      hit['card-x:' + i] = { x: r.x + cw - 16, y: r.y - 8, width: 24, height: 24 };
    }
    ctx.restore();
  });
  if (editing && kinds.length < 6) {
    const r = slot(kinds.length);
    ctx.setLineDash([5, 5]); ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(r.x + 1, r.y + 1, cw - 2, ch - 2, 16); ctx.stroke(); ctx.setLineDash([]);
    text('+ ' + t('Widget'), r.x + cw / 2, r.y + ch / 2 + 5, 13, '#dce4da', 700, 'center');
    hit['card-add'] = r;
  }
  if (dragCard) {
    ctx.save(); ctx.globalAlpha = 0.9; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 20;
    homeCard(pointer.x - dragCard.dx, pointer.y - dragCard.dy, cw, ch, kinds[dragCard.from]);
    ctx.restore();
  }
  if (picker) {
    const free = Object.keys(HOME_KINDS).filter(k => !kinds.includes(k));
    box(c.x, c.y + 30, c.width, 60, 16, 'rgba(24,28,24,.97)');
    let px = c.x + 12;
    for (const k of free) {
      ctx.font = `600 11px ${FONT}`;
      const w = ctx.measureText(t(HOME_KINDS[k])).width + 26;
      const b = { x: px, y: c.y + 47, width: w, height: 26 };
      box(b.x, b.y, w, 26, 13, inside(pointer.x, pointer.y, b) ? '#c6e994' : 'rgba(255,255,255,.1)');
      text(HOME_KINDS[k], b.x + w / 2, b.y + 17, 11, inside(pointer.x, pointer.y, b) ? '#10160d' : '#fff', 600, 'center');
      hit['pick:' + k] = b;
      px += w + 6;
    }
    if (!free.length) text(t('All widgets are on Home.'), c.x + 16, c.y + 64, 11, '#9aa596', 500);
  }
}

// Home edit clicks; returns true when handled.
function homeEditClick(x, y) {
  if (inside(x, y, hit['home-edit'])) { editing = !editing; picker = false; sound('click'); return true; }
  if (!editing) return false;
  const kinds = homeCards();
  if (picker) {
    const k = Object.keys(HOME_KINDS).find(n => inside(x, y, hit['pick:' + n]));
    if (k) { saveCards([...kinds, k]); sound('click'); }
    picker = false;
    return true;
  }
  const rm = kinds.findIndex((_, i) => inside(x, y, hit['card-x:' + i]));
  if (rm >= 0) { kinds.splice(rm, 1); saveCards(kinds); sound('close'); return true; }
  if (inside(x, y, hit['card-add'])) { picker = true; return true; }
  return true; // in edit mode cards don't open apps
}

function drawSmall(x, w, h) {
  if (phase === 'rest' || phase === 'boot') {
    if (!window.__roboDrawRest?.(x + w / 2, h / 2)) drawEyes(x + w / 2, h / 2, 0.9);
    return;
  }
  drawRobo(x + 26, h / 2 + 2, 20);
  const status = window.__roboCompactStatus?.();
  const media = window.__roboCompactMedia?.();
  if (status) text(status.text, x + 48, h / 2 + 4, 10, status.color || '#dce4da', 600, 'left', w - 66);
  else if (media) {
    text(media.title, x + 48, h / 2 + 4, 10, '#dce4da', 600, 'left', w - 90);
    media.draw(x + w - 30, h / 2 + 7, true);
  }
}

function contentRect() {
  return { x: island.x + SIZE.side, y: SIZE.top, width: island.width - SIZE.side * 2, height: island.height - SIZE.top - SIZE.bottom - SIZE.tabs + 10 };
}

function drawFrame(now, dt) {
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  hit = {};

  if (phase === 'boot' && now - bootAt > 1100) { phase = 'rest'; sound('intro'); }
  stepShape(dt);
  const w = Math.max(1, shape.w), h = Math.max(1, shape.h);
  const x = innerWidth / 2 - w / 2;
  island = { x, y: 0, width: w, height: h };

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.3)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 3;
  islandPath(x, w, h, shape.r);
  ctx.fillStyle = '#000';
  ctx.fill();
  ctx.restore();
  // Open island glows in the cover colour from the bottom up.
  const tint = phase === 'open' && prefOn('tint') && window.roboMedia?.state().active ? window.roboMedia.tint() : null;
  if (tint) {
    ctx.save();
    islandPath(x, w, h, shape.r);
    const g = ctx.createLinearGradient(0, h * 0.35, 0, h);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(${tint.map(v => Math.round(v * 0.75)).join(',')},0.75)`);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }

  // Soft moving aurora inside the open island, plus a thin glowing rim.
  if (phase === 'open' && prefOn('effects')) {
    const tnow = performance.now() / 1000;
    const col = tint || [110, 160, 120];
    ctx.save();
    islandPath(x, w, h, shape.r);
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 2; i++) {
      const ax = x + w * (0.3 + 0.4 * Math.sin(tnow * 0.21 + i * 2.4) * 0.5 + i * 0.4), ay = h * (0.9 + 0.12 * Math.cos(tnow * 0.3 + i));
      const rg = ctx.createRadialGradient(ax, ay, 0, ax, ay, w * 0.45);
      rg.addColorStop(0, `rgba(${col.join(',')},0.16)`);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(x, 0, w, h);
    }
    ctx.restore();
    ctx.save();
    islandPath(x, w, h, shape.r);
    const rim = ctx.createLinearGradient(x, 0, x + w, 0);
    const p = (Math.sin(tnow * 0.8) + 1) / 2;
    rim.addColorStop(0, 'rgba(255,255,255,0.02)');
    rim.addColorStop(Math.max(0.01, Math.min(0.99, p)), `rgba(${col.map(v => Math.min(255, v + 90)).join(',')},0.35)`);
    rim.addColorStop(1, 'rgba(255,255,255,0.02)');
    ctx.strokeStyle = rim; ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  islandPath(x, w, h, shape.r);
  ctx.clip();
  const openK = Math.max(0, Math.min(1, (w - 380) / (SIZE.openW - 392)));
  if (phase === 'open' && openK > 0) {
    ctx.globalAlpha = openK;
    topBar(x, w);
    tabBar(x, w, h);
    // Corner grip: drag to make the whole island bigger or smaller.
    const g = { x: x + w - 34, y: h - 30, width: 18, height: 18 };
    ctx.strokeStyle = resizing || inside(pointer.x, pointer.y, g) ? '#ffffff' : 'rgba(255,255,255,.28)';
    ctx.lineWidth = 1.5;
    for (const o of [5, 10]) { ctx.beginPath(); ctx.moveTo(g.x + 14 - o, g.y + 14); ctx.lineTo(g.x + 14, g.y + 14 - o); ctx.stroke(); }
    hit.grip = g;
    const c = contentRect();
    ctx.save();
    ctx.beginPath(); ctx.rect(c.x - 16, c.y - 10, c.width + 32, c.height + 20); ctx.clip();
    // New view slides up and fades in.
    const k = Math.min(1, (now - viewAt) / 260), ease = 1 - Math.pow(1 - k, 3);
    ctx.globalAlpha = openK * ease;
    ctx.translate(0, (1 - ease) * 12);
    try { view === 'home' ? drawHome(c) : views[view]?.draw(c); } catch (err) { console.error(`[view ${view}]`, err); }
    ctx.restore();
    // Click ripples.
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i], k2 = (now - r.at) / 450;
      if (k2 >= 1) { ripples.splice(i, 1); continue; }
      ctx.strokeStyle = `rgba(255,255,255,${0.35 * (1 - k2)})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(r.x, r.y, 6 + k2 * 34, 0, Math.PI * 2); ctx.stroke();
    }
  } else if (phase !== 'open' || w < 380) {
    const fade = phase === 'boot' ? Math.max(0, Math.min(1, (now - bootAt - 500) / 400)) : Math.max(0, 1 - Math.abs(h - goal().h) / 20);
    ctx.globalAlpha = fade;
    drawSmall(x, w, h);
  }
  ctx.restore();

  if (phase !== 'open') hit.island = island; // clicking the small island opens it
  canvas.style.cursor = Object.entries(hit).some(([k, b]) => k !== 'island' && inside(pointer.x, pointer.y, b)) ? 'pointer' : 'default';
}

// ---- Hover / leave logic -------------------------------------------------------------

function updateHover(now) {
  if (phase === 'boot') return;
  const over = pointer.known && pointer.x >= island.x && pointer.x <= island.x + island.width && pointer.y <= island.height + 2;
  const peeking = now < peekUntil;
  if (phase === 'rest') {
    if (over || peeking) { setPhase('peek'); overSince = over ? now : null; }
  } else if (phase === 'peek') {
    if (over) {
      overSince ??= now;
      if (now - overSince > PEEK_TO_OPEN_MS) openView(view);
    } else {
      overSince = null;
      if (!peeking) setPhase('rest');
    }
  } else if (phase === 'open') {
    if (over || askDone || pinned || resizing) { leftSince = null; return; }
    leftSince ??= now;
    if (now - leftSince > (view === 'home' ? LEAVE_MS.home : LEAVE_MS.view)) collapse();
  }
}

// Tell main which rect should catch the mouse; everything else clicks through to the desktop.
let sentRect = '';
function sendHitRect() {
  const r = phase === 'boot' ? null : resizing ? { x: 0, y: 0, width: innerWidth, height: innerHeight }
    : { x: Math.round(island.x - 4), y: 0, width: Math.round(island.width + 8), height: Math.round(island.height + 4) };
  const key = JSON.stringify(r);
  if (key === sentRect) return;
  sentRect = key;
  window.robo.setHitRect(r);
}

// ---- Input -------------------------------------------------------------------------

canvas.addEventListener('click', async e => {
  const x = e.clientX, y = e.clientY;
  if (phase === 'open' && prefOn('effects')) ripples.push({ x, y, at: performance.now() });
  if (phase !== 'open') { if (inside(x, y, island)) openView('home'); return; }
  if (inside(x, y, hit.settings)) { window.robo.openSettings(); collapse(); return; }
  if (inside(x, y, hit.pin)) { pinned = !pinned; localStorage.setItem('robo:pinned', pinned ? 'on' : 'off'); sound('click'); return; }
  if (inside(x, y, hit.grip)) return;
  const tab = APPS.find(([id]) => inside(x, y, hit['tab:' + id]));
  if (tab) { sound('click'); openView(tab[0]); return; }
  if (inside(x, y, hit.volume)) { const b = hit.volume; window.robo.volumeSet({ level: Math.round(100 * Math.max(0, Math.min(1, (x - b.x - 4) / (b.width - 8)))) }); return; }
  if (inside(x, y, hit.mute)) { window.robo.volumeSet({ muted: !window.roboVolume().muted }); return; }
  if (view === 'home' && homeEditClick(x, y)) return;
  if (view === 'home') {
    const links = window.roboLinks?.get() || [];
    const i = links.findIndex((_, n) => inside(x, y, hit['link:' + n]));
    if (i >= 0) { sound('click'); window.robo.openUrl(links[i].url); return; }
    if (inside(x, y, hit['card:music-toggle'])) { window.roboMedia.toggle(); return; }
    if (inside(x, y, hit['card:focus-toggle'])) { window.roboFocus.toggle(); return; }
    const card = ['agents:monitor', 'music:media', 'focus:focus', 'weather:today', 'calendar:today'].find(k => inside(x, y, hit['card:' + k.split(':')[0]]));
    if (card) { sound('click'); openView(card.split(':')[1]); }
    return;
  }
  try { await views[view]?.click?.(x, y); } catch (err) { console.error(`[click ${view}]`, err); }
});

addEventListener('keydown', e => {
  if (phase === 'open' && view !== 'home') {
    try { if (views[view]?.keydown?.(e)) return; } catch (err) { console.error(err); }
  }
  if (e.key === 'Escape') collapse();
});

// Right-click: tuck the island away (Ctrl+Alt+H or the tray brings it back).
canvas.addEventListener('contextmenu', e => {
  e.preventDefault();
  if (!inside(e.clientX, e.clientY, island)) return;
  collapse();
  window.robo.tuckIsland?.();
});

// The Settings window shares localStorage; react to its changes.
addEventListener('storage', e => {
  if (e.key === 'robo:sound') soundEnabled = e.newValue !== 'off';
  if (e.key === 'robo:pinned') pinned = e.newValue === 'on';
});

addEventListener('mousemove', e => {
  pointer = { x: e.clientX, y: e.clientY, known: true };
  if (resizing) {
    const next = Math.round(Math.min(1.5, Math.max(0.75, resizing.s0 + (e.screenX - resizing.sx) / 700)) * 20) / 20;
    if (next !== resizing.now) { resizing.now = next; window.robo.setIslandScale(next); }
  }
});
canvas.addEventListener('mousedown', e => {
  if (phase === 'open' && view === 'home' && editing && !picker) {
    const i = cardSlots.findIndex(r => inside(e.clientX, e.clientY, r));
    if (i >= 0 && !inside(e.clientX, e.clientY, hit['card-x:' + i])) dragCard = { from: i, dx: e.clientX - cardSlots[i].x, dy: e.clientY - cardSlots[i].y };
  }
  if (phase === 'open' && e.button === 0 && inside(e.clientX, e.clientY, hit.grip)) {
    const s0 = Number(localStorage.getItem('robo:scale') || 1);
    resizing = { sx: e.screenX, s0, now: s0 };
  }
});
addEventListener('mouseup', e => {
  if (dragCard) {
    const kinds = homeCards();
    let to = cardSlots.findIndex(r => inside(e.clientX, e.clientY, r));
    if (to < 0) to = dragCard.from;
    const [k] = kinds.splice(dragCard.from, 1);
    kinds.splice(to, 0, k);
    saveCards(kinds);
    dragCard = null;
  }
  if (!resizing) return;
  localStorage.setItem('robo:scale', String(resizing.now));
  resizing = null;
});
window.robo.onPointer?.(p => { if (p && Number.isFinite(p.x)) pointer = { x: p.x, y: p.y, known: Boolean(p.inside) }; });

window.robo.onCommand?.(cmd => {
  if (cmd?.type === 'toggle') phase === 'open' ? collapse() : openView('home');
  if (cmd?.type === 'view' && cmd.view) openView(cmd.view);
});

// ---- Canvas size + loop -----------------------------------------------------------------

function fitCanvas() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  if (canvas.width === Math.round(innerWidth * dpr) && canvas.height === Math.round(innerHeight * dpr)) return;
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
fitCanvas();
addEventListener('resize', fitCanvas);
setInterval(fitCanvas, 2000); // DPI changes when the window moves to another screen
document.fonts?.load(`600 12px ${FONT}`);

let lastTick = performance.now();
let skip = false;
function tick(now) {
  requestAnimationFrame(tick);
  const idle = phase === 'rest' && !pointer.known && Math.abs(shape.vw) + Math.abs(shape.vh) < 1;
  if (idle && (skip = !skip)) return; // 30 fps while nothing happens
  const dt = Math.min(0.05, (now - lastTick) / 1000);
  lastTick = now;
  try {
    updateHover(now);
    drawFrame(now, dt);
    sendHitRect();
  } catch (err) {
    console.error('[frame]', err);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    canvas.width = 0; fitCanvas();
  }
}
requestAnimationFrame(tick);

// Dev screenshots (ROBO_SHOTS): step frames by hand, since rAF stalls while the screen is off.
window.__roboDev = {
  step(frames, pointerAt) {
    if (pointerAt) pointer = { ...pointerAt, known: true };
    for (let i = 0; i < frames; i++) { const t = lastTick + 16.7; lastTick = t; updateHover(t); drawFrame(t, 1 / 60); }
    let probe = 'ok';
    try { if (view !== 'home') views[view]?.draw(contentRect()); } catch (e) { probe = e.stack; }
    return `${phase}:${view} ${probe}`;
  }
};
