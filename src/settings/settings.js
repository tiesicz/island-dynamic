// Settings window. Island-only preferences live in localStorage ('robo:*', shared with the island window,
// which reacts through the 'storage' event); window, system and connection settings go to main over IPC.
'use strict';

const api = window.robo;
const t = s => (window.__roboT ? window.__roboT(s) : s);
const pref = (k, d) => localStorage.getItem('robo:' + k) ?? d;
const setPref = (k, v) => localStorage.setItem('robo:' + k, String(v));
const on = (k, d = true) => pref(k, d ? 'on' : 'off') !== 'off';

function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k != null) n.append(k.nodeType ? k : document.createTextNode(t(String(k))));
  return n;
}
const card = (title, ...rows) => el('div', { className: 'card' }, title ? el('h3', {}, title) : null, ...rows);
const row = (label, hint, control) => el('div', { className: 'row' }, el('div', { className: 'label' }, t(label), hint ? el('small', {}, hint) : null), control);

function toggle(value, onChange) {
  const s = el('div', { className: 'switch' + (value ? ' on' : ''), role: 'switch', tabIndex: 0 });
  s.onclick = () => { s.classList.toggle('on'); onChange(s.classList.contains('on')); };
  return s;
}
const prefToggle = (key, d = true, after) => toggle(on(key, d), v => { setPref(key, v ? 'on' : 'off'); after?.(v); });

function seg(options, current, onChange) {
  const box = el('div', { className: 'seg' });
  for (const [value, label] of options) {
    const b = el('button', { className: String(value) === String(current) ? 'on' : '' }, label);
    b.onclick = () => { [...box.children].forEach(c => c.classList.remove('on')); b.classList.add('on'); onChange(value); };
    box.append(b);
  }
  return box;
}
const prefSeg = (key, options, d, after) => seg(options, pref(key, d), v => { setPref(key, v); after?.(v); });

function textField(value, placeholder, onSave) {
  const i = el('input', { type: 'text', value: value || '', placeholder: t(placeholder) });
  i.onchange = () => onSave(i.value.trim(), i);
  return i;
}
const button = (label, onClick, cls = '') => { const b = el('button', { className: 'b ' + cls }, label); b.onclick = onClick; return b; };
const message = () => el('div', { className: 'msg' });
const say = (m, text, err = false) => { m.textContent = t(text || ''); m.className = 'msg' + (err ? ' err' : ''); };

// ---- Pages ------------------------------------------------------------------------

const PAGES = [
  ['general', '⚙', 'General', async () => {
    const [app, win] = await Promise.all([api.appSettingsGet(), api.windowGet()]);
    const screens = win.displays.map(d => [d.id, d.name]);
    return [
      card('Basics',
        row('Language', null, prefSeg('lang', [['en', 'English'], ['de', 'Deutsch']], window.__roboLang(), () => location.reload())),
        row('Sound effects', null, prefToggle('sound')),
        row('Start with Windows', null, toggle(app.startWithWindows, v => api.appSettingsSet({ startWithWindows: v })))),
      card('Screen',
        row('Hide in full screen', 'Games, videos and slides stay undisturbed.', toggle(win.gameMode, v => api.windowSet({ gameMode: v }))),
        screens.length > 1 ? row('Show on', null, seg(screens, win.displayId, v => api.windowSet({ displayId: Number(v) }))) : row('Show on', 'Only one screen found.', el('span')))
    ];
  }],
  ['island', '⬭', 'Island', () => [
    card('Look',
      row('Style', null, prefSeg('style', [['attached', 'Attached'], ['floating', 'Floating']], 'attached', v => api.setIslandStyle(v))),
      row('Size', null, prefSeg('scale', [['0.85', 'Small'], ['1', 'Normal'], ['1.18', 'Large']], '1', v => api.setIslandScale(Number(v)))),
      row('Resting island', 'What the small island shows while idle.', prefSeg('rest', [['eyes', 'Eyes'], ['clock', 'Clock'], ['stats', 'CPU/RAM']], 'eyes')),
      row('Colour from album art', 'Tints the open island with the cover colour.', prefToggle('tint')),
      row('Effects', 'Moving glow, glowing rim, click ripples.', prefToggle('effects')),
      row('Stay open (pin)', 'Same as the pin button in the island.', prefToggle('pinned', false)),
      row('Robo colour', null, (() => {
        const box = el('div', { className: 'dots' });
        for (const [name, color] of Object.entries({ white: '#ffffff', mint: '#b9f6ca', sky: '#8fd3ff', pink: '#ffb3d9', amber: '#ffd166' })) {
          const d = el('div', { className: 'dot' + (pref('eye', 'white') === name ? ' on' : ''), title: name });
          d.style.background = color;
          d.onclick = () => { setPref('eye', name); [...box.children].forEach(c => c.classList.remove('on')); d.classList.add('on'); };
          box.append(d);
        }
        return box;
      })()))
  ]],
  ['home', '⌂', 'Home', () => [
    (() => {
      const kinds = { agents: 'AI agents', music: 'Now playing', focus: 'Focus timer', weather: 'Weather', calendar: 'Next event', system: 'CPU & RAM', day: 'Day progress' };
      const get = () => { try { return JSON.parse(pref('home-cards', '["agents","music","focus"]')); } catch { return ['agents', 'music', 'focus']; } };
      return card('Widgets on Home', el('p', { className: 'lead', style: 'margin:6px 16px' }, t('Tip: on Home, click ✎ to drag widgets around. Up to 6.')),
        ...Object.entries(kinds).map(([k, label]) => row(label, null, toggle(get().includes(k), v => {
          const a = get().filter(x => x !== k);
          if (v) a.push(k);
          setPref('home-cards', JSON.stringify(a.slice(0, 6)));
        }))));
    })(),
    card('Clock', row('24-hour clock', null, prefToggle('clock24'))),
    linksCard()
  ]],
  ['music', '♫', 'Music & Lyrics', async () => {
    const sp = await api.spotifyConfigGet();
    const m = message();
    return [
      card('Lyrics',
        row('Synced lyrics', 'From the open LRCLIB database.', prefToggle('lyrics')),
        row('Lyric line in the small island', null, prefToggle('pill-lyrics'))),
      card('Spotify devices (optional)',
        row('Client ID', `Create a free app at developer.spotify.com with redirect URI ${sp.redirectUri}.`,
          textField(sp.clientId, '32-character Client ID', async v => { const r = await api.spotifyConfigSet(v); say(m, r.ok ? 'Saved.' : r.error, !r.ok); })),
        row('Status', null, sp.connected ? button('Disconnect', async () => { await api.spotifyDisconnect(); say(m, 'Disconnected.'); }, 'danger') : el('span', { className: 'status' }, t('Not linked'))),
        m)
    ];
  }],
  ['calendar', '◷', 'Calendar & Weather', async () => {
    const s = await api.todayGet();
    const m = message();
    const save = async patch => { const r = await api.todayConfig(patch); say(m, r.ok ? 'Saved.' : r.error, !r.ok); };
    return [
      card('Weather', row('City', 'Weather from Open-Meteo, no key needed.', textField(s.city, 'e.g. Berlin', v => save({ city: v })))),
      card('Calendar',
        row('iCal link', 'Works with Google Calendar, Outlook and Apple iCloud.', textField(s.calendarUrl, 'https:// or webcal://', v => save({ calendarUrl: v }))),
        el('p', { className: 'lead', style: 'margin:4px 16px 12px' }, t('Google Calendar: calendar.google.com → Settings → your calendar → "Secret address in iCal format" → copy it here.')),
        m)
    ];
  }],
  ['drop', '⇪', 'Phone drop', async () => {
    const m = message();
    const qrBox = el('div');
    const render = info => {
      qrBox.replaceChildren();
      if (info?.on) qrBox.append(el('div', { className: 'qr' }, el('img', { src: info.qr, alt: 'QR code' }),
        el('div', {}, el('p', {}, t('Scan with your phone camera (same Wi-Fi), then pick files.')), el('code', {}, info.url))));
    };
    render(await api.dropInfo());
    return [
      el('p', { className: 'lead' }, t('Send photos and files from your phone to this PC over your own Wi-Fi. Nothing goes through the internet. Files land in Downloads\\Island Drop and on the shelf.')),
      card('Phone drop',
        row('Receive files', 'Windows may ask once to allow network access.', toggle((await api.dropInfo()).on, async v => {
          const r = await api.dropSet(v);
          say(m, r.ok ? '' : r.error, !r.ok);
          render(r);
        })),
        qrBox, m)
    ];
  }],
  ['connections', '⇄', 'Connections', async () => {
    const m = message();
    const page = el('div');
    const draw = st => {
      const item = (name, connected, hint, connect, disconnect, error) => row(name, error || hint,
        el('div', { className: 'seg' },
          el('span', { className: 'status' + (connected ? ' ok' : ''), style: 'align-self:center;margin-right:8px' }, t(connected ? 'Connected' : 'Not connected')),
          connected ? button('Disconnect', () => run(disconnect), 'danger') : button('Connect', () => run(connect), 'primary')));
      page.replaceChildren(
        el('p', { className: 'lead' }, t('Connect writes the needed entries into the tool\'s own config file. A backup copy is saved next to it first; your other settings stay untouched.')),
        card('Coding agents',
          item('Claude Code', st.claude, `Live sessions, Allow/Deny and your 5-hour limit. File: ${st.claudeFile}`, api.claudeConnect, api.claudeDisconnect, st.claudeError),
          item('Codex', st.codex, `Finished turns as cards. File: ${st.codexFile}`, api.codexConnect, api.codexDisconnect),
          m),
        card('Manual setup', row('Copy the config instead', null, el('div', { className: 'seg' },
          button('Claude config', async () => { await api.monitorCopyConfig(); say(m, 'Copied.'); }),
          button('Codex line', async () => { await api.monitorCopyCodex(); say(m, 'Copied.'); })))));
    };
    async function run(fn) {
      const r = await fn();
      say(m, r.ok ? (r.note || 'Done. Start a new session to see it.') : r.error, !r.ok);
      draw(r.status);
    }
    draw(await api.connectionsStatus());
    return [page];
  }],
  ['ai', '✦', 'AI', async () => {
    let st = await api.aiSettingsGet();
    const m = message();
    const box = el('div');
    const draw = () => {
      const id = st.provider, p = st.providers[id];
      const keyInput = el('input', { type: 'password', placeholder: t(p.hasKey ? 'Saved (encrypted). Paste a new key to replace it.' : 'Paste your API key here') });
      const modelInput = el('input', { type: 'text', value: p.model });
      const list = el('datalist', { id: 'models' });
      modelInput.setAttribute('list', 'models');
      p.models.forEach(x => list.append(el('option', { value: x })));
      const urlInput = el('input', { type: 'text', value: p.url });
      const save = async () => {
        const upd = { [id + 'Model']: modelInput.value, [id + 'Url']: urlInput.value };
        if (keyInput.value.trim()) upd[id + 'Key'] = keyInput.value;
        try { st = await api.aiSettingsSave(upd); keyInput.value = ''; return true; } catch (e) { say(m, e.message, true); return false; }
      };
      box.replaceChildren(
        card('Provider', row('Use', 'Ollama and LM Studio run free on your PC. The others need your own key.',
          seg(Object.entries(st.providers).map(([k, v]) => [k, v.label + (v.needsKey && v.hasKey ? ' ✓' : '')]), id, async v => { st = await api.aiSettingsSave({ provider: v }); say(m, ''); draw(); }))),
        card(p.label,
          p.needsKey ? row('API key', id === 'deepseek' ? 'platform.deepseek.com → API keys. The account needs credit.' : 'Stored encrypted by Windows.', keyInput) : null,
          row('Model', 'Load models asks the provider which ones your key can use.', el('div', { className: 'seg' }, modelInput, list,
            button('Load models', async () => {
              if (!(await save())) return;
              say(m, 'Loading…');
              const r = await api.aiModels();
              if (!r.ok) { say(m, r.error, true); return; }
              list.replaceChildren(...r.models.map(x => el('option', { value: x })));
              say(m, `${r.models.length} models found: ${r.models.slice(0, 6).join(', ')}`);
            }))),
          row('Server URL', null, urlInput),
          row('', null, el('div', { className: 'seg' },
            p.needsKey && p.hasKey ? button('Remove key', async () => { st = await api.aiSettingsClearKey(id); say(m, 'Key removed.'); draw(); }, 'danger') : null,
            button('Save', async () => { if (await save()) { say(m, 'Saved.'); draw(); } }),
            button('Save & test', async () => {
              if (!(await save())) return;
              say(m, 'Testing…');
              const r = await api.aiSettingsTest();
              say(m, r.ok ? `Works: "${r.reply}"` : r.error, !r.ok);
              draw2();
            }, 'primary'))),
          m));
      function draw2() { /* keep message, refresh ticks */ const keep = [m.textContent, m.className]; draw(); [m.textContent, m.className] = keep; }
    };
    draw();
    return [box];
  }],
  ['keys', '⌨', 'Keyboard shortcuts', async () => {
    const keys = await api.keysGet();
    const m = message();
    const names = { toggle: 'Open / close island', tuck: 'Tuck away / bring back', media: 'Music', chat: 'Chat', today: 'Today', focus: 'Focus', project: 'Project', monitor: 'AI Monitor', 'ai-settings': 'AI Setup', settings: 'Settings' };
    const show = a => (a ? a.replace('CommandOrControl', 'Ctrl') : t('Not set'));
    const rows = Object.keys(names).map(id => {
      const b = el('button', { className: 'b key' }, show(keys.map[id]));
      b.onclick = () => {
        b.textContent = t('Press keys…');
        const grab = async e => {
          e.preventDefault();
          if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return;
          removeEventListener('keydown', grab, true);
          const accel = e.key === 'Escape' ? '' : [e.ctrlKey && 'CommandOrControl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.key.length === 1 ? e.key.toUpperCase() : e.key].filter(Boolean).join('+');
          keys.map[id] = accel;
          const r = await api.keysSet(keys.map);
          b.textContent = show(accel);
          say(m, r.busy?.length ? `Taken by another app: ${r.busy.join(', ')}` : 'Saved.', Boolean(r.busy?.length));
        };
        addEventListener('keydown', grab, true);
      };
      return row(names[id], null, b);
    });
    return [el('p', { className: 'lead' }, t('Click a shortcut, then press the new keys. Escape clears it.')), card('Shortcuts', ...rows, m)];
  }],
  ['features', '☰', 'Features', () => [
    el('p', { className: 'lead' }, t('A switched-off feature does no background work.')),
    card('Features',
      row('Clipboard history', 'Kept in memory only, never written to disk.', prefToggle('clipboard', true, v => api.clipboardWatch(v))),
      row('Volume pop-up', 'Shows the volume when it changes.', prefToggle('volume-hud')),
      row('Song change pop-up', null, prefToggle('song-peek')),
      row('Focus countdown in the small island', null, prefToggle('pill-focus')),
      row('Low battery warning', null, prefToggle('battery')))
  ]],
  ['about', 'ⓘ', 'About', async () => {
    const app = await api.appSettingsGet();
    return [card(null,
      row('Island Dynamic', `Version ${app.version} · free, open source (MIT), no account.`, button('GitHub', () => api.openUrl('https://github.com/tiesicz/island-dynamic'))),
      row('Shortcuts', 'Ctrl+Alt+T opens the island, right-click tucks it away.', el('span')))];
  }]
];

function linksCard() {
  let links = [];
  try { links = JSON.parse(pref('links', '[]')); } catch {}
  const m = message();
  const rows = [0, 1, 2, 3].map(i => row(`Link ${i + 1}`, null, textField(links[i] ? `${links[i].name} ${links[i].url}` : '', 'Name https://example.com', v => {
    const match = v.match(/^(.*?)\s*(https:\/\/\S+)$/i);
    if (v && !match) { say(m, 'Format: Name https://… (only https links)', true); return; }
    links[i] = v ? { name: (match[1] || new URL(match[2]).hostname).slice(0, 18), url: match[2] } : null;
    setPref('links', JSON.stringify(links.filter(Boolean)));
    say(m, 'Saved.');
  })));
  return card('Links on Home', ...rows, m);
}

// ---- Navigation -----------------------------------------------------------------------

const nav = document.getElementById('nav');
const main = document.getElementById('page');
async function show(id) {
  const [, , title, build] = PAGES.find(p => p[0] === id) || PAGES[0];
  [...nav.querySelectorAll('button')].forEach(b => b.classList.toggle('on', b.dataset.id === id));
  main.replaceChildren(el('h2', {}, title));
  main.append(...await build());
  sessionStorage.setItem('page', id);
}
for (const [id, icon, title] of PAGES) {
  const b = el('button', {}, el('i', {}, icon), title);
  b.dataset.id = id;
  b.onclick = () => show(id);
  nav.append(b);
}
document.title = t('Settings');
show(new URLSearchParams(location.search).get('page') || sessionStorage.getItem('page') || 'general');
