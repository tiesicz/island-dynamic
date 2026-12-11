(function monitorView() {
  'use strict';

  let state = { sessions: [] };
  window.roboAgents = () => state;
  let message = '';
  const seenPending = new Set();
  const COLORS = { busy: '#ffb347', waiting: '#ffb347', error: '#ff6b6b', done: '#8ee07a', idle: '#8f998d' };
  const LABEL = { busy: 'Working', waiting: 'Needs you', error: 'Error', done: 'Done', idle: 'Idle' };

  function apply(next) {
    state = next || { sessions: [] };
    for (const s of state.sessions) {
      if (s.pending && !seenPending.has(s.pending.id)) {
        seenPending.add(s.pending.id);
        window.roboViews.open('monitor'); // permission requests pop the island open
      }
    }
  }
  window.robo.onMonitorState?.(apply);
  window.robo.monitorGet?.().then(apply).catch(() => {});

  function top() {
    const order = ['waiting', 'error', 'busy', 'done'];
    const now = Date.now();
    const live = state.sessions.filter(s => s.status !== 'done' || now - s.updatedAt < 90000);
    return live.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status))[0] || null;
  }

  // Traffic-light eyes + compact text for the small island.
  window.__roboEyes = () => {
    const s = top();
    if (!s || s.status === 'idle') return null;
    return { color: COLORS[s.status], blink: s.status === 'waiting' };
  };
  window.roboStatus.add(10, () => {
    const s = top();
    if (!s || s.status === 'idle') return null;
    const detail = s.status === 'waiting' && s.pending ? `${s.pending.tool}: ${s.pending.detail}` : s.status === 'busy' ? (s.activity?.[0] || 'Working…') : LABEL[s.status];
    return { text: `${s.project} · ${detail}`, color: COLORS[s.status] };
  });

  function ago(t) {
    const s = Math.round((Date.now() - t) / 1000);
    return s < 60 ? `${s}s` : s < 3600 ? `${Math.round(s / 60)}m` : `${Math.round(s / 3600)}h`;
  }

  function drawLimits(x, y, width) {
    const l = state.limits;
    if (!l?.five_hour) return 0;
    const used = l.five_hour.used;
    const color = used >= 90 ? '#ff6b6b' : used >= 70 ? '#ffb347' : ui.C.accent;
    text('5H LIMIT', x, y + 12, 9, '#849080', 700);
    box(x + 62, y + 6, 160, 6, 3, '#1c241c');
    box(x + 62, y + 6, Math.max(4, 160 * used / 100), 6, 3, color);
    let info = `${used}%`;
    if (l.five_hour.resets_at) {
      const at = typeof l.five_hour.resets_at === 'number' ? new Date(l.five_hour.resets_at * (l.five_hour.resets_at < 1e12 ? 1000 : 1)) : new Date(l.five_hour.resets_at);
      if (!isNaN(at)) info += ` · resets ${at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    }
    if (l.seven_day) info += ` · week ${l.seven_day.used}%`;
    text(info, x + 232, y + 13, 10, ui.C.text, 500, 'left', width - 232);
    return 24;
  }

  function draw(content) {
    let { x, y, width, height } = content;
    const off = drawLimits(x, y, width);
    y += off; height -= off;
    if (state.error) text(state.error, x + width, y + 10, 9, ui.C.danger, 600, 'right', 300);
    if (!state.sessions.length) {
      drawRobo(x + 40, y + 60, 60);
      text('AI Monitor', x + 92, y + 34, 15, '#fff', 600);
      ui.wrap('Follow Claude Code sessions live: which file it edits, which command it runs, and Allow/Deny permission requests right here. Copy the hook config, then paste it into ~/.claude/settings.json.', width - 100, 10)
        .forEach((line, i) => text(line, x + 92, y + 54 + i * 14, 10, ui.C.dim));
      ui.btn({ x: x + 92, y: y + 112, width: 150, height: 30 }, 'mon-copy', 'Copy Claude config', { primary: true });
      ui.btn({ x: x + 250, y: y + 112, width: 150, height: 30 }, 'mon-codex', 'Copy Codex config');
      if (message) text(message, x + 410, y + 131, 10, ui.C.accent, 500, 'left', width - 410);
      return;
    }
    const cardH = 62, gap = 8;
    const max = Math.floor((height + gap) / (cardH + gap));
    state.sessions.slice(0, max).forEach((s, i) => {
      const cy = y + i * (cardH + gap);
      box(x, cy, width, cardH, 12, '#0e130e');
      ctx.save(); ctx.fillStyle = COLORS[s.status]; ctx.beginPath(); ctx.arc(x + 16, cy + 17, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      text(s.project + (s.agent ? ` · ${s.agent}` : ''), x + 28, cy + 21, 12, '#fff', 600, 'left', 200);
      if (s.model || s.context != null) text([s.model, s.context != null ? `context ${s.context}%` : ''].filter(Boolean).join(' · '), x + width - 34, cy + 21, 9, ui.C.dim, 500, 'right');
      text(`${LABEL[s.status]} · ${ago(s.updatedAt)} ago`, x + 236, cy + 21, 9, COLORS[s.status], 600);
      ui.btn({ x: x + width - 26, y: cy + 6, width: 20, height: 20 }, 'mon-x:' + s.id, '×');
      if (s.pending) {
        text(`${s.pending.tool}: ${s.pending.detail}`, x + 16, cy + 46, 11, ui.C.text, 500, 'left', width - 200);
        ui.btn({ x: x + width - 172, y: cy + 30, width: 80, height: 26 }, 'mon-allow:' + s.pending.id, 'Allow', { primary: true });
        ui.btn({ x: x + width - 86, y: cy + 30, width: 80, height: 26 }, 'mon-deny:' + s.pending.id, 'Deny', { danger: true });
      } else {
        text(s.activity?.[0] || s.prompt || '', x + 16, cy + 46, 10, ui.C.dim, 400, 'left', width - 32);
      }
    });
  }

  async function click(x, y) {
    if (inside(x, y, hit['mon-copy'])) { await window.robo.monitorCopyConfig(); message = 'Copied! Paste into ~/.claude/settings.json'; return true; }
    if (inside(x, y, hit['mon-codex'])) { await window.robo.monitorCopyCodex(); message = 'Copied! Paste into ~/.codex/config.toml'; return true; }
    const allow = ui.hitTest(x, y, 'mon-allow:');
    if (allow) { await window.robo.monitorDecide(allow, 'allow'); return true; }
    const deny = ui.hitTest(x, y, 'mon-deny:');
    if (deny) { await window.robo.monitorDecide(deny, 'deny'); return true; }
    const dismiss = ui.hitTest(x, y, 'mon-x:');
    if (dismiss) { await window.robo.monitorDismiss(dismiss); return true; }
    return false;
  }

  window.roboViews.register('monitor', {
    height: () => (state.sessions.length ? Math.min(290, 68 + Math.min(3, state.sessions.length) * 70) : 230) + (state.limits?.five_hour ? 24 : 0),
    draw, click
  });
})();
