(function focusView() {
  'use strict';

  // State survives a reload: { kind: 'focus'|'break', minutes, endsAt (ms) | null, left (sec, while paused) }
  const KEY = 'robo:focus';
  let t = { kind: 'focus', minutes: 25, endsAt: null, left: 25 * 60 };
  try { t = { ...t, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
  let doneAt = 0;

  const save = () => localStorage.setItem(KEY, JSON.stringify(t));
  const remaining = () => (t.endsAt ? Math.max(0, (t.endsAt - Date.now()) / 1000) : t.left);
  const running = () => Boolean(t.endsAt);
  const fmt = sec => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

  function setMinutes(m) {
    t.minutes = Math.max(1, Math.min(180, Math.round(m)));
    if (!running()) t.left = t.minutes * 60;
    save();
  }
  function start() { t.endsAt = Date.now() + remaining() * 1000; doneAt = 0; save(); }
  function pause() { t.left = remaining(); t.endsAt = null; save(); }
  function reset(kind = t.kind, minutes = kind === 'break' ? 5 : t.minutes) {
    t = { kind, minutes, endsAt: null, left: minutes * 60 };
    save();
  }

  // Finish check runs every second even when the view is closed.
  setInterval(() => {
    if (!running() || remaining() > 0) return;
    const was = t.kind;
    t.endsAt = null; t.left = 0; save();
    doneAt = Date.now();
    sound('intro');
    try { new Notification(was === 'focus' ? 'Focus done' : 'Break over', { body: was === 'focus' ? 'Nice work. Time for a short break?' : 'Ready for the next round?', silent: true }); } catch {}
    window.roboViews.open('focus');
  }, 1000);

  window.roboStatus.add(20, () => {
    if (localStorage.getItem('robo:pill-focus') === 'off') return null;
    if (running()) return { text: `${t.kind === 'focus' ? 'Focus' : 'Break'} · ${fmt(remaining())}`, color: t.kind === 'focus' ? '#c6e994' : '#8fd3ff' };
    if (doneAt && Date.now() - doneAt < 60000) return { text: t.kind === 'focus' ? 'Focus done ✓' : 'Break over', color: '#8ee07a' };
    return null;
  });

  window.roboFocus = {
    text: () => fmt(remaining()), running, kind: () => t.kind,
    toggle: () => { if (running()) pause(); else { if (remaining() <= 0) reset(); start(); } }
  };

  function draw(content) {
    const { x, y, width, height } = content;
    const sec = remaining();
    const total = (t.minutes || 1) * 60;

    // Ring
    const cx = x + 70, cy = y + height / 2, r = 54;
    ctx.save();
    ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.strokeStyle = '#1c241c';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = t.kind === 'focus' ? '#c6e994' : '#8fd3ff';
    ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, sec / total)); ctx.stroke();
    ctx.restore();
    text(fmt(sec), cx, cy + 9, 26, '#fff', 600, 'center');
    text(t.kind === 'focus' ? 'FOCUS' : 'BREAK', cx, cy + 28, 9, '#849080', 700, 'center');
    hit['f-ring'] = { x: cx - r, y: cy - r, width: r * 2, height: r * 2 };

    const bx = x + 160, bw = width - 160;
    ui.label('MINUTES (scroll on the ring to fine-tune)', bx, y + 10);
    const presets = [5, 15, 25, 45, 60, 90];
    const pw = (bw - 5 * 6) / 6;
    presets.forEach((m, i) => ui.btn({ x: bx + i * (pw + 6), y: y + 20, width: pw, height: 28 }, 'f-m:' + m, String(m), { active: t.minutes === m && t.kind === 'focus' }));

    const ay = y + 62;
    ui.btn({ x: bx, y: ay, width: 120, height: 34 }, 'f-go', running() ? 'Pause' : sec < total && sec > 0 ? 'Resume' : 'Start', { primary: true });
    ui.btn({ x: bx + 128, y: ay, width: 90, height: 34 }, 'f-reset', 'Reset');
    ui.btn({ x: bx + 226, y: ay, width: 110, height: 34 }, 'f-break', '5 min break', { active: t.kind === 'break' });

    const tip = doneAt ? (t.kind === 'focus' ? 'Done! Take a 5 minute break.' : 'Break over. Start the next focus round.')
      : running() ? 'The small island shows the countdown. You can close this.' : 'Pick minutes, then Start.';
    text(tip, bx, ay + 60, 10, ui.C.dim, 500, 'left', bw);
  }

  async function click(x, y) {
    const m = ui.hitTest(x, y, 'f-m:');
    if (m) { reset('focus', Number(m)); return true; }
    if (inside(x, y, hit['f-go'])) {
      if (running()) pause();
      else { if (remaining() <= 0) reset(); start(); }
      return true;
    }
    if (inside(x, y, hit['f-reset'])) { reset(t.kind); doneAt = 0; return true; }
    if (inside(x, y, hit['f-break'])) { reset('break', 5); start(); return true; }
    return false;
  }

  function keydown(event) {
    if (event.key === ' ') { event.preventDefault(); running() ? pause() : start(); return true; }
    return false;
  }

  canvas.addEventListener('wheel', event => {
    if (window.roboViews.current() !== 'focus' || running() || !inside(event.clientX, event.clientY, hit['f-ring'])) return;
    t.kind = 'focus';
    setMinutes(t.minutes + (event.deltaY < 0 ? 1 : -1));
  }, { passive: true });

  window.roboViews.register('focus', { height: 196, draw, click, keydown });
})();
