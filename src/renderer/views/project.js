(function projectView() {
  'use strict';

  let info = { count: 0 };
  let query = '';
  let results = [];
  let selected = null; // { rel, text, line }
  let scroll = 0;
  let resultScroll = 0;

  async function runSearch() {
    const r = await window.robo.projectSearch(query);
    info = r; results = r.results || []; resultScroll = 0;
  }

  async function open(result) {
    const r = await window.robo.projectRead(result.rel);
    if (r.ok) { selected = { rel: r.rel, lines: r.text.split('\n'), line: result.line }; scroll = Math.max(0, result.line - 4); }
  }

  function draw(content) {
    const { x, y, width, height } = content;
    if (!info.root) {
      drawRobo(x + 40, y + 60, 60);
      text('Project', x + 92, y + 40, 15, '#fff', 600);
      text('Pick a code folder and search every file, fully local. .git, node_modules and .env are skipped.', x + 92, y + 60, 10, ui.C.dim, 400, 'left', width - 100);
      ui.btn({ x: x + 92, y: y + 80, width: 140, height: 30 }, 'p-choose', 'Choose folder', { primary: true });
      return;
    }
    // Top bar
    ui.field({ x, y, width: width - 200, height: 28 }, 'p-search', query, `Search ${info.count} files in ${info.name}…`);
    ui.btn({ x: x + width - 194, y, width: 70, height: 28 }, 'p-rescan', info.scanning ? '…' : 'Rescan');
    ui.btn({ x: x + width - 118, y, width: 118, height: 28 }, 'p-choose', 'Other folder');

    const listW = Math.round(width * 0.38);
    const bodyY = y + 36, bodyH = height - 36;
    box(x, bodyY, listW, bodyH, 10, '#0e130e');
    const rowH = 30;
    const rows = Math.floor((bodyH - 4) / rowH);
    ui.clip({ x, y: bodyY, width: listW, height: bodyH }, 10, () => {
      if (!results.length) text(query ? 'No matches' : 'Type to search', x + 12, bodyY + 22, 10, ui.C.faint);
      results.slice(resultScroll, resultScroll + rows).forEach((r, i) => {
        const b = { x: x + 4, y: bodyY + 4 + i * rowH, width: listW - 8, height: rowH - 2 };
        const active = selected?.rel === r.rel;
        if (active || inside(pointer.x, pointer.y, b)) box(b.x, b.y, b.width, b.height, 7, active ? '#243024' : '#1a221a');
        const name = r.rel.split('/').pop();
        text(name + (r.line ? `:${r.line}` : ''), b.x + 8, b.y + 12, 10, '#fff', 600, 'left', b.width - 16);
        text(r.snippet || r.rel, b.x + 8, b.y + 24, 8.5, ui.C.dim, 400, 'left', b.width - 16);
        hit['p-r:' + (resultScroll + i)] = b;
      });
    });

    // Code viewer
    const vx = x + listW + 8, vw = width - listW - 8;
    const viewer = { x: vx, y: bodyY, width: vw, height: bodyH };
    box(vx, bodyY, vw, bodyH, 10, '#080b08');
    hit['p-viewer'] = viewer;
    if (!selected) { text('Select a file', vx + vw / 2, bodyY + bodyH / 2, 10, ui.C.faint, 500, 'center'); return; }
    text(selected.rel, vx + 10, bodyY + 14, 9, '#849080', 600, 'left', vw - 70);
    ui.btn({ x: vx + vw - 56, y: bodyY + 3, width: 52, height: 18 }, 'p-reveal', 'Show');
    const lineH = 13;
    const visible = Math.floor((bodyH - 24) / lineH);
    scroll = Math.max(0, Math.min(scroll, selected.lines.length - visible));
    ui.clip({ x: vx, y: bodyY + 20, width: vw, height: bodyH - 20 }, 0, () => {
      for (let i = 0; i < visible; i++) {
        const n = scroll + i;
        if (n >= selected.lines.length) break;
        const ly = bodyY + 32 + i * lineH;
        if (n + 1 === selected.line) box(vx + 2, ly - 10, vw - 4, lineH, 3, '#1f2a14');
        monoText(String(n + 1).padStart(4), vx + 6, ly, 9, '#4a5648', 500);
        monoText(selected.lines[n].replace(/\t/g, '  ').slice(0, 200), vx + 40, ly, 9, '#cfd8cc', 400);
      }
    });
  }

  async function click(x, y) {
    if (inside(x, y, hit['p-choose'])) { info = await window.robo.projectChoose(); selected = null; await runSearch(); return true; }
    if (inside(x, y, hit['p-rescan'])) { info = await window.robo.projectRescan(); await runSearch(); return true; }
    if (inside(x, y, hit['p-reveal']) && selected) { window.robo.projectReveal(selected.rel); return true; }
    if (inside(x, y, hit['p-search'])) { await edit(''); return true; }
    const r = ui.hitTest(x, y, 'p-r:');
    if (r != null) { await open(results[Number(r)]); return true; }
    return false;
  }

  async function edit(initial) {
    const value = await window.__roboAsk(hit['p-search'], initial || query, { placeholder: 'Search files and code…' });
    if (value != null) { query = value; await runSearch(); if (results[0]) await open(results[0]); }
  }

  function keydown(event) {
    if (!info.root) return false;
    if (event.key.length === 1 && !event.ctrlKey && !event.altKey) { event.preventDefault(); edit(query + event.key); return true; }
    return false;
  }

  canvas.addEventListener('wheel', event => {
    if (window.roboViews.current() !== 'project') return;
    const d = event.deltaY > 0 ? 3 : -3;
    if (inside(event.clientX, event.clientY, hit['p-viewer'])) scroll = Math.max(0, scroll + d);
    else resultScroll = Math.max(0, Math.min(Math.max(0, results.length - 5), resultScroll + Math.sign(d)));
  }, { passive: true });

  window.roboViews.register('project', {
    height: 290, draw, click, keydown,
    enter: async () => { info = await window.robo.projectGet(); if (info.root && !results.length) await runSearch(); }
  });
})();
