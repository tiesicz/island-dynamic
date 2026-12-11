(function chatView() {
  'use strict';

  let history = [];
  let loaded = false;
  let slot = Number(localStorage.getItem('robo:chat-slot')) || 0;
  let sending = false;
  let error = '';
  let scroll = 0; // lines scrolled up from the bottom
  let maxScroll = 0;

  async function enter() {
    if (loaded) return;
    loaded = true;
    try { history = await window.robo.chatHistoryGet(slot); } catch {}
  }

  async function switchSlot(next) {
    if (sending || next === slot) return;
    slot = next; localStorage.setItem('robo:chat-slot', String(slot));
    history = []; error = ''; scroll = 0;
    try { history = await window.robo.chatHistoryGet(slot); } catch {}
  }

  function layoutLines(width) {
    const lines = [];
    for (const msg of history) {
      const user = msg.role === 'user';
      lines.push({ who: user ? 'You' : 'Robo', user, head: true });
      for (const line of ui.wrap(msg.content, width - 30, 11)) lines.push({ text: line, user });
      lines.push({ gap: true });
    }
    if (sending) lines.push({ who: 'Robo', head: true }, { text: 'thinking…', dim: true });
    return lines;
  }

  function draw(content) {
    const { x, y, width, height } = content;
    const area = { x, y, width, height: height - 42 };
    box(area.x, area.y, area.width, area.height, 12, '#0b0f0b');

    const lines = layoutLines(area.width);
    const lineH = 16;
    const visible = Math.floor((area.height - 12) / lineH);
    maxScroll = Math.max(0, lines.length - visible);
    scroll = Math.min(scroll, maxScroll);
    const start = Math.max(0, lines.length - visible - scroll);

    ui.clip(area, 12, () => {
      if (!history.length && !sending) {
        text('Ask Robo anything. Type to start.', x + width / 2, y + area.height / 2, 11, ui.C.faint, 500, 'center');
      }
      let ly = area.y + 18;
      for (const line of lines.slice(start, start + visible)) {
        const lx = line.user ? area.x + area.width - 14 : area.x + 14;
        const align = line.user ? 'right' : 'left';
        if (line.head) text(line.who, lx, ly, 9, '#849080', 700, align);
        else if (line.text != null) text(line.text, lx, ly, 11, line.dim ? ui.C.dim : line.user ? ui.C.accent : ui.C.text, 400, align);
        ly += line.gap ? 6 : lineH;
      }
    });
    if (maxScroll > 0 && scroll > 0) text('↓ newer', area.x + area.width - 12, area.y + area.height - 8, 9, ui.C.dim, 600, 'right');

    const inY = y + height - 34;
    for (let i = 0; i < 4; i++) ui.btn({ x: x + i * 30, y: inY, width: 26, height: 32 }, 'chat-slot:' + i, String(i + 1), { active: i === slot });
    ui.btn({ x: x + 124, y: inY, width: 58, height: 32 }, 'chat-buddy', 'Buddy');
    ui.field({ x: x + 188, y: inY, width: width - 338, height: 32 }, 'chat-input', '', error || (sending ? 'Waiting for reply…' : 'Message Robo… (Enter to send)'));
    ui.btn({ x: x + width - 142, y: inY, width: 70, height: 32 }, 'chat-send', 'Send', { primary: true });
    ui.btn({ x: x + width - 66, y: inY, width: 66, height: 32 }, 'chat-clear', 'Clear', { danger: true });
  }

  async function compose(initial = '') {
    if (sending) return;
    const value = await window.__roboAsk(hit['chat-input'], initial, { placeholder: 'Message Robo…' });
    if (value && value.trim()) await send(value.trim());
  }

  // Buddy: ask about the screen. A screenshot (without the island) goes to the AI with this message only.
  async function buddy() {
    if (sending) return;
    const de = window.__roboLang() === 'de';
    const value = await window.__roboAsk(hit['chat-input'], '', { placeholder: de ? 'Frage zu deinem Bildschirm (leer = erklär mir das)' : 'Ask about your screen (empty = explain it)' });
    if (value == null) return;
    await send(value.trim() || (de ? 'Was ist auf meinem Bildschirm? Erklär es kurz.' : 'What is on my screen? Explain briefly.'), true);
  }

  async function send(prompt, screen = false) {
    sending = true; error = ''; scroll = 0;
    history = [...history, { role: 'user', content: (screen ? '📷 ' : '') + prompt, timestamp: Date.now() }];
    try {
      const r = await window.robo.chatSend(prompt, slot, screen);
      if (r.ok) history = r.history;
      else { history = history.slice(0, -1); error = r.error; }
    } catch (err) {
      history = history.slice(0, -1); error = err.message;
    } finally {
      sending = false;
    }
    if (!error && window.roboViews.current() === 'chat') compose();
  }

  async function click(x, y) {
    const pick = ui.hitTest(x, y, 'chat-slot:');
    if (pick) { await switchSlot(Number(pick)); return true; }
    if (inside(x, y, hit['chat-buddy'])) { buddy(); return true; }
    if (inside(x, y, hit['chat-input']) || inside(x, y, hit['chat-send'])) { compose(); return true; }
    if (inside(x, y, hit['chat-clear'])) {
      await window.robo.chatHistoryClear(slot);
      history = []; error = '';
      return true;
    }
    return false;
  }

  function keydown(event) {
    if (event.key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey) {
      event.preventDefault();
      compose(event.key);
      return true;
    }
    if (event.key === 'Enter') { compose(); return true; }
    return false;
  }

  canvas.addEventListener('wheel', event => {
    if (window.roboViews.current() !== 'chat') return;
    scroll = Math.max(0, Math.min(maxScroll, scroll + (event.deltaY < 0 ? 3 : -3)));
  }, { passive: true });

  window.roboViews.register('chat', { height: 290, draw, click, keydown, enter });
})();
