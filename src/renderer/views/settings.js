(function settingsView() {
  'use strict';

  let tab = 'general';
  let app = null;      // { startWithWindows, version }
  let win = null;      // { displays, displayId, gameMode }
  let spotify = null;  // { clientId, redirectUri, connected }
  let message = '';

  const pref = (key, fallback) => localStorage.getItem('robo:' + key) || fallback;
  const setPref = (key, value) => localStorage.setItem('robo:' + key, value);

  async function enter() {
    message = '';
    [app, win, spotify] = await Promise.all([
      window.robo.appSettingsGet().catch(() => ({})),
      window.robo.windowGet().catch(() => ({ displays: [] })),
      window.robo.spotifyConfigGet().catch(() => ({}))
    ]);
  }

  function row(y, x, labelText, options, current, key, w = 84) {
    text(labelText, x, y + 19, 11, ui.C.text, 500);
    let bx = x + 160;
    for (const [value, name] of options) {
      ui.btn({ x: bx, y, width: w, height: 28 }, `s-${key}:${value}`, name, { active: String(current) === String(value) });
      bx += w + 6;
    }
  }

  function draw(content) {
    const { x, y, width } = content;
    [['general', 'General'], ['island', 'Island'], ['music', 'Music & Links']].forEach(([id, name], i) => {
      ui.btn({ x: x + i * 118, y, width: 112, height: 26 }, 's-tab:' + id, name, { active: tab === id });
    });
    const top = y + 40;

    if (tab === 'general') {
      row(top, x, 'Sound effects', [['on', 'On'], ['off', 'Off']], soundEnabled ? 'on' : 'off', 'sound');
      row(top + 34, x, 'Start with Windows', [['true', 'On'], ['false', 'Off']], Boolean(app?.startWithWindows), 'login');
      row(top + 68, x, 'Hide in full screen', [['true', 'On'], ['false', 'Off']], win?.gameMode !== false, 'game');
      const displays = (win?.displays || []).slice(0, 4);
      row(top + 136, x, 'Language', [['en', 'English'], ['de', 'Deutsch']], window.__roboLang(), 'lang');
      if (displays.length > 1) row(top + 102, x, 'Screen', displays.map(d => [d.id, d.name.replace('Screen ', '#')]), win.displayId, 'display', 84);
      else text('Screen: one screen found', x, top + 121, 11, ui.C.faint, 500);
    }

    if (tab === 'island') {
      row(top, x, 'Style', [['attached', 'Attached'], ['floating', 'Floating']], pref('style', 'attached'), 'style');
      row(top + 34, x, 'Size', [['0.85', 'Small'], ['1', 'Normal'], ['1.18', 'Large']], pref('scale', '1'), 'scale');
      row(top + 68, x, 'Resting island', [['eyes', 'Eyes'], ['clock', 'Clock'], ['stats', 'CPU/RAM']], pref('rest', 'eyes'), 'rest');
      text('Robo colour', x, top + 121, 11, ui.C.text, 500);
      Object.entries(window.ROBO_EYE_COLORS).forEach(([name, color], i) => {
        const cx = x + 174 + i * 36, cy = top + 116;
        const b = { x: cx - 13, y: cy - 13, width: 26, height: 26 };
        ctx.save();
        ctx.fillStyle = color; ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI * 2); ctx.fill();
        if (pref('eye', 'white') === name) { ctx.strokeStyle = ui.C.accent; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, 13, 0, Math.PI * 2); ctx.stroke(); }
        ctx.restore();
        hit['s-eye:' + name] = b;
      });
    }

    if (tab === 'music') {
      row(top, x, 'Song lyrics (LRCLIB)', [['on', 'On'], ['off', 'Off']], pref('lyrics', 'on'), 'lyrics');
      text('Spotify Client ID', x, top + 53, 11, ui.C.text, 500);
      ui.field({ x: x + 160, y: top + 34, width: 220, height: 28 }, 's-spotify', spotify?.clientId || '', 'Optional: device switching');
      ui.btn({ x: x + 386, y: top + 34, width: 56, height: 28 }, 's-spotify-help', 'How?');
      if (spotify?.connected) ui.btn({ x: x + 448, y: top + 34, width: 84, height: 28 }, 's-spotify-off', 'Disconnect', { danger: true });
      text('Links on Home', x, top + 87, 11, ui.C.text, 500);
      const links = window.roboLinks.get();
      for (let i = 0; i < 4; i++) {
        const l = links[i];
        const b = { x: x + 160 + (i % 2) * 190, y: top + 68 + Math.floor(i / 2) * 34, width: 184, height: 28 };
        ui.field(b, 's-link:' + i, l ? `${l.name} · ${l.url.replace(/^https:\/\//, '')}` : '', '+ Name https://…');
      }
    }

    text(message || `Robo Island ${app?.version || ''} · free, local, no account · right-click island = tuck away`, x, y + 238, 9, message ? ui.C.accent : ui.C.faint, 500, 'left', width);
  }

  async function click(x, y) {
    const key = ui.hitTest(x, y, 's-');
    if (!key) return false;
    const [name, ...rest] = key.split(':');
    const value = rest.join(':');
    message = '';
    if (name === 'tab') tab = value;
    if (name === 'sound') { soundEnabled = value === 'on'; setPref('sound', value); }
    if (name === 'login') app = await window.robo.appSettingsSet({ startWithWindows: value === 'true' });
    if (name === 'game') { await window.robo.windowSet({ gameMode: value === 'true' }); win.gameMode = value === 'true'; }
    if (name === 'display') { await window.robo.windowSet({ displayId: Number(value) }); win.displayId = Number(value); }
    if (name === 'style') { setPref('style', value); window.robo.setIslandStyle(value); }
    if (name === 'scale') { setPref('scale', value); window.robo.setIslandScale(Number(value)); }
    if (name === 'rest') setPref('rest', value);
    if (name === 'lang') setPref('lang', value);
    if (name === 'eye') setPref('eye', value);
    if (name === 'lyrics') setPref('lyrics', value);
    if (name === 'spotify') {
      const id = await window.__roboAsk(hit['s-spotify'], spotify?.clientId || '', { placeholder: '32-character Client ID' });
      if (id != null) {
        const r = await window.robo.spotifyConfigSet(id);
        message = r.ok ? 'Saved. Open Music → Link devices to sign in.' : r.error;
        spotify = await window.robo.spotifyConfigGet();
      }
    }
    if (name === 'spotify-help') {
      message = `developer.spotify.com → Create app → Redirect URI ${spotify?.redirectUri} → copy Client ID`;
      window.robo.openUrl('https://developer.spotify.com/dashboard');
    }
    if (name === 'spotify-off') { await window.robo.spotifyDisconnect(); spotify = await window.robo.spotifyConfigGet(); message = 'Spotify disconnected.'; }
    if (name === 'link') {
      const i = Number(value);
      const links = window.roboLinks.get();
      const cur = links[i] ? `${links[i].name} ${links[i].url}` : '';
      const input = await window.__roboAsk(hit['s-link:' + i], cur, { placeholder: 'Name https://example.com (empty = remove)' });
      if (input != null) {
        const m = input.trim().match(/^(.*?)\s*(https:\/\/\S+)$/i);
        if (!input.trim()) links.splice(i, 1);
        else if (m) links[i] = { name: (m[1] || new URL(m[2]).hostname).slice(0, 18), url: m[2] };
        else message = 'Format: Name https://… (only https links)';
        window.roboLinks.set(links.filter(Boolean));
      }
    }
    return true;
  }

  // Apply saved window prefs on start.
  window.robo.setIslandStyle(pref('style', 'attached'));
  window.robo.setIslandScale(Number(pref('scale', '1')));

  window.roboViews.register('settings', { height: 316, draw, click, enter });
})();
