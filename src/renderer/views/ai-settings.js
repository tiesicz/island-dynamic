(function aiSettingsView() {
  'use strict';

  let settings = null;
  let status = '';
  let statusOk = true;
  let busy = false;

  async function refresh() {
    try { settings = await window.robo.aiSettingsGet(); } catch (err) { status = err.message; statusOk = false; }
  }

  async function save(updates) {
    try { settings = await window.robo.aiSettingsSave(updates); return true; }
    catch (err) { status = err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); statusOk = false; return false; }
  }

  function draw(content) {
    const { x, y, width } = content;
    if (!settings) { text('Loading…', x, y + 20, 11, ui.C.dim); return; }
    const id = settings.provider;
    const p = settings.providers[id];

    ui.label('AI PROVIDER', x, y + 8);
    const ids = Object.keys(settings.providers);
    const gap = 6, chipW = (width - gap * (ids.length - 1)) / ids.length;
    ids.forEach((pid, i) => {
      const info = settings.providers[pid];
      const mark = info.needsKey && !info.hasKey ? '' : ' ✓';
      ui.btn({ x: x + i * (chipW + gap), y: y + 16, width: chipW, height: 28 }, 'ai-p:' + pid, info.label + (pid === id ? mark : ''), { active: pid === id });
    });

    const half = (width - 10) / 2;
    const rowY = y + 70;
    if (p.needsKey) {
      ui.label('API KEY', x, rowY - 6);
      ui.field({ x, y: rowY, width: half, height: 30 }, 'ai-key', p.hasKey ? '•••••••••••• (saved, encrypted)' : '', 'Click to paste your API key');
    } else {
      ui.label('SERVER URL', x, rowY - 6);
      ui.field({ x, y: rowY, width: half, height: 30 }, 'ai-url', p.url);
    }
    ui.label('MODEL', x + half + 10, rowY - 6);
    ui.field({ x: x + half + 10, y: rowY, width: half - 34, height: 30 }, 'ai-model', p.model);
    ui.btn({ x: x + width - 30, y: rowY, width: 30, height: 30 }, 'ai-next-model', '↻');

    const btnY = rowY + 44;
    ui.btn({ x, y: btnY, width: 130, height: 30 }, 'ai-test', busy ? 'Testing…' : 'Test connection', { primary: true });
    if (p.needsKey && p.hasKey) ui.btn({ x: x + 138, y: btnY, width: 90, height: 30 }, 'ai-clear', 'Remove key', { danger: true });
    if (status) text(status, x + 240, btnY + 19, 10, statusOk ? ui.C.accent : ui.C.danger, 500, 'left', width - 240);
  }

  async function click(x, y) {
    const pid = ui.hitTest(x, y, 'ai-p:');
    if (pid) { status = ''; await save({ provider: pid }); return true; }
    if (!settings) return false;
    const id = settings.provider;
    const p = settings.providers[id];

    if (inside(x, y, hit['ai-key'])) {
      const value = await window.__roboAsk(hit['ai-key'], '', { secret: true, placeholder: `${p.label} API key, then Enter` });
      if (value && value.trim() && await save({ [id + 'Key']: value })) { status = 'Key saved (encrypted).'; statusOk = true; }
      return true;
    }
    if (inside(x, y, hit['ai-url'])) {
      const value = await window.__roboAsk(hit['ai-url'], p.url);
      if (value && /^https?:\/\//i.test(value.trim())) await save({ [id + 'Url']: value });
      else if (value) { status = 'URL must start with http:// or https://'; statusOk = false; }
      return true;
    }
    if (inside(x, y, hit['ai-model'])) {
      const value = await window.__roboAsk(hit['ai-model'], p.model, { placeholder: p.models.join(', ') });
      if (value && value.trim()) await save({ [id + 'Model']: value });
      return true;
    }
    if (inside(x, y, hit['ai-next-model'])) {
      const list = p.models;
      const next = list[(list.indexOf(p.model) + 1) % list.length];
      await save({ [id + 'Model']: next });
      return true;
    }
    if (inside(x, y, hit['ai-clear'])) {
      settings = await window.robo.aiSettingsClearKey(id);
      status = 'Key removed.'; statusOk = true;
      return true;
    }
    if (inside(x, y, hit['ai-test']) && !busy) {
      busy = true; status = '';
      try {
        const r = await window.robo.aiSettingsTest();
        status = r.ok ? `Connected: "${r.reply}"` : r.error;
        statusOk = r.ok;
      } finally { busy = false; }
      return true;
    }
    return false;
  }

  window.roboViews.register('ai-settings', { height: 220, draw, click, enter: refresh });
})();
