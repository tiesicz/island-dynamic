// Shared canvas widgets for view modules. Relies on globals from shell.js: ctx, box, text, inside, pointer, hit.
(function uiKit() {
  'use strict';

  const C = {
    accent: '#c6e994', accentHover: '#d4f6a5', ink: '#12180f',
    field: '#131813', fieldHover: '#1a221a', line: '#2a322a', lineHover: '#3a4a3a',
    text: '#dce4da', dim: '#8f998d', faint: '#5a6a5a', danger: '#ff7b6b'
  };

  function stroke(b, color, r = 8, width = 1) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.roundRect(b.x + 0.5, b.y + 0.5, b.width - 1, b.height - 1, r);
    ctx.stroke();
    ctx.restore();
  }

  // Clickable text field; value shown, placeholder when empty.
  function field(b, key, value, placeholder = '') {
    const over = inside(pointer.x, pointer.y, b);
    box(b.x, b.y, b.width, b.height, 8, over ? C.fieldHover : C.field);
    stroke(b, over ? C.lineHover : C.line);
    text(value || placeholder, b.x + 10, b.y + b.height / 2 + 4, 11, value ? '#fff' : C.faint, 400, 'left', b.width - 20);
    hit[key] = b;
  }

  function label(value, x, y) { text(value, x, y, 9, '#849080', 600); }

  function btn(b, key, value, { primary = false, danger = false, active = false } = {}) {
    const over = inside(pointer.x, pointer.y, b);
    const fill = primary ? (over ? C.accentHover : C.accent) : active ? '#243024' : over ? '#222822' : '#171c17';
    box(b.x, b.y, b.width, b.height, Math.min(15, b.height / 2), fill);
    if (active) stroke(b, C.accent, Math.min(15, b.height / 2));
    const color = primary ? C.ink : danger ? C.danger : active ? '#fff' : C.text;
    text(value, b.x + b.width / 2, b.y + b.height / 2 + 4, 10, color, 600, 'center', b.width - 8);
    hit[key] = b;
  }

  // Round icon button for transport controls.
  function iconBtn(cx, cy, r, key, glyph, primary = false) {
    const b = { x: cx - r, y: cy - r, width: r * 2, height: r * 2 };
    const over = inside(pointer.x, pointer.y, b);
    ctx.save();
    ctx.fillStyle = primary ? (over ? C.accentHover : C.accent) : over ? '#242b24' : '#171c17';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    text(glyph, cx, cy + 5, primary ? 14 : 12, primary ? C.ink : C.text, 700, 'center');
    hit[key] = b;
  }

  function wrap(value, maxWidth, size = 11) {
    ctx.save();
    ctx.font = `${size}px Inter, "Segoe UI", sans-serif`;
    const out = [];
    for (const para of String(value || '').split('\n')) {
      let line = '';
      for (const word of para.split(/\s+/)) {
        const next = line ? line + ' ' + word : word;
        if (ctx.measureText(next).width > maxWidth && line) { out.push(line); line = word; }
        else line = next;
      }
      out.push(line);
    }
    ctx.restore();
    return out;
  }

  function hitTest(x, y, prefix) {
    for (const key of Object.keys(hit)) {
      if (key.startsWith(prefix) && inside(x, y, hit[key])) return key.slice(prefix.length);
    }
    return null;
  }

  function clip(b, r, fn) {
    ctx.save();
    ctx.beginPath(); ctx.roundRect(b.x, b.y, b.width, b.height, r); ctx.clip();
    try { fn(); } finally { ctx.restore(); }
  }

  window.ui = { C, stroke, field, label, btn, iconBtn, wrap, hitTest, clip };
})();
