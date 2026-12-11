(function mediaView() {
  'use strict';

  let media = { active: false };
  let receivedAt = performance.now();
  let spotify = null; // Spotify Web API state, only when the user connected their own client ID
  let devices = null;
  let message = '';

  // Synced lyrics (LRCLIB) for the current track; off via Settings.
  let lyrics = { key: '', lines: [] };
  function onState(next) {
    media = next || { active: false };
    receivedAt = performance.now();
    const key = media.active ? `${media.artist}|${media.title}` : '';
    if (key === lyrics.key) return;
    lyrics = { key, lines: [] };
    if (key && media.playing && media.title && localStorage.getItem('robo:song-peek') !== 'off') window.__roboPeek?.(3000);
    if (!key || !media.title || localStorage.getItem('robo:lyrics') === 'off') return;
    window.robo.lyricsGet({ artist: media.artist, title: media.title, album: media.album, duration: media.duration })
      .then(r => { if (lyrics.key === key) lyrics.lines = r.lines || []; }).catch(() => {});
  }
  function lyricLine() {
    if (!lyrics.lines.length) return '';
    const pos = position() + 0.3;
    let line = '';
    for (const l of lyrics.lines) { if (l.t > pos) break; line = l.text; }
    return line;
  }
  window.__roboLyricLine = lyricLine;

  window.robo.onMediaState?.(onState);
  window.robo.mediaGet?.().then(next => { if (next) onState(next); }).catch(() => {});

  function position() {
    if (!media.active) return 0;
    const pos = media.position + (media.playing ? (performance.now() - receivedAt) / 1000 : 0);
    return Math.min(pos, media.duration || pos);
  }

  function fmt(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  }

  function appName(id = '') {
    if (/spotify/i.test(id)) return 'Spotify';
    if (/chrome/i.test(id)) return 'Chrome';
    if (/msedge|edge/i.test(id)) return 'Edge';
    if (/firefox/i.test(id)) return 'Firefox';
    return id.replace(/\.exe$/i, '').split(/[!_.]/)[0] || 'Media';
  }

  // Cover: Spotify art when available, otherwise a tile generated from the title (stays offline).
  const artCache = new Map();
  function coverImage(url) {
    if (!url) return null;
    if (!artCache.has(url)) {
      const img = new Image();
      img.src = url;
      artCache.set(url, img);
      if (artCache.size > 8) artCache.delete(artCache.keys().next().value);
    }
    const img = artCache.get(url);
    return img.complete && img.naturalWidth ? img : null;
  }

  function drawCover(x, y, size) {
    const img = coverImage(media.art || (spotify?.track?.name === media.title ? spotify?.track?.image_url : ''));
    ui.clip({ x, y, width: size, height: size }, 12, () => {
      if (img) { ctx.drawImage(img, x, y, size, size); return; }
      let h = 0;
      for (const ch of (media.title || '') + (media.artist || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      const g = ctx.createLinearGradient(x, y, x + size, y + size);
      g.addColorStop(0, `hsl(${h % 360} 55% 38%)`);
      g.addColorStop(1, `hsl(${(h >> 8) % 360} 60% 16%)`);
      ctx.fillStyle = g;
      ctx.fillRect(x, y, size, size);
      text((media.title || '♫').trim().charAt(0).toUpperCase(), x + size / 2, y + size / 2 + 12, 34, 'rgba(255,255,255,.85)', 700, 'center');
    });
  }

  function drawEqualizer(x, y, playing) {
    const t = performance.now() / 1000;
    for (let i = 0; i < 4; i++) {
      const h = playing ? 4 + Math.abs(Math.sin(t * (3 + i) + i * 1.7)) * 9 : 3;
      box(x + i * 4, y - h, 2.5, h, 1, ui.C.accent);
    }
  }

  function draw(content) {
    const { x, y, width } = content;
    if (devices) return drawDevices(content);
    if (!media.active) {
      drawRobo(x + 40, y + 50, 56);
      text('Nothing playing', x + 90, y + 42, 15, '#fff', 600);
      text('Start music in Spotify, a browser or any player. It shows up here.', x + 90, y + 62, 10, ui.C.dim, 400, 'left', width - 100);
      ui.btn({ x: x + 90, y: y + 80, width: 120, height: 30 }, 'm-open', 'Open Spotify');
      return;
    }

    if (lyrics.lines.length) return drawWithLyrics(content);
    const size = 104;
    drawCover(x, y + 2, size);
    const tx = x + size + 16, tw = width - size - 16;
    drawEqualizer(tx, y + 14, media.playing);
    text(appName(media.app), tx + 22, y + 13, 9, '#849080', 700);
    text(media.title || (media.playing ? 'Playing' : 'Paused'), tx, y + 36, 15, '#fff', 600, 'left', tw - 110);
    text([media.artist, media.album].filter(Boolean).join(' · '), tx, y + 54, 10, ui.C.dim, 400, 'left', tw - 110);

    // Progress line (click to seek); hidden when the player publishes no timeline
    const barY = y + 72, barW = tw;
    if (media.duration > 0) {
    const frac = media.duration > 0 ? position() / media.duration : 0;
    const bar = { x: tx, y: barY - 6, width: barW, height: 14 };
    const over = inside(pointer.x, pointer.y, bar);
    box(tx, barY, barW, over ? 5 : 3, 2, '#253025');
    box(tx, barY, Math.max(3, barW * frac), over ? 5 : 3, 2, ui.C.accent);
    if (media.canSeek) hit['m-seek'] = bar;
    text(fmt(position()), tx, barY + 18, 9, ui.C.dim);
    text(fmt(media.duration), tx + barW, barY + 18, 9, ui.C.dim, 400, 'right');
    }

    // Transport
    const cy = y + 112, cx = tx + barW / 2;
    ui.iconBtn(cx - 46, cy, 15, 'm-prev', '⏮');
    ui.iconBtn(cx, cy, 19, 'm-toggle', media.playing ? '❚❚' : '▶', true);
    ui.iconBtn(cx + 46, cy, 15, 'm-next', '⏭');
    const vol = window.roboVolume?.();
    if (vol && vol.level != null) {
      const vx = cx + 90, vw = Math.max(40, tx + barW - vx - 4);
      ui.btn({ x: vx - 4, y: cy - 12, width: 24, height: 24 }, 'm-mute', vol.muted ? '🔇' : '🔊');
      const track = { x: vx + 26, y: cy - 8, width: vw - 30, height: 16 };
      box(track.x, cy - 2, track.width, 4, 2, '#253025');
      box(track.x, cy - 2, track.width * vol.level / 100, 4, 2, vol.muted ? '#5a6a5a' : ui.C.text);
      hit['m-vol'] = track;
    }

    // Device switch (needs the optional Spotify Web API link)
    if (/spotify/i.test(media.app || '')) {
      ui.btn({ x: x + width - 92, y: y + 4, width: 92, height: 26 }, 'm-devices', spotify ? 'Devices' : 'Link devices');
    }
    const line = lyricLine();
    if (line) text('♪ ' + line, x + width / 2, y + 152, 12, ui.C.accent, 600, 'center', width);
    if (message) text(message, x, y + 128, 9, ui.C.danger, 500, 'left', size + 10);
  }

  // Lyrics layout: compact player on the left, scrolling synced lines on the right.
  let lyricScroll = 0;
  function lyricIndex() {
    const pos = position() + 0.3;
    let i = -1;
    for (let n = 0; n < lyrics.lines.length; n++) { if (lyrics.lines[n].t > pos) break; i = n; }
    return i;
  }
  function drawWithLyrics({ x, y, width, height }) {
    const lw = 200, size = 64;
    drawCover(x, y + 4, size);
    drawEqualizer(x + size + 12, y + 14, media.playing);
    text(media.title || '', x + size + 12, y + 36, 13, '#fff', 700, 'left', lw - size - 14);
    text(media.artist || '', x + size + 12, y + 53, 10, ui.C.dim, 500, 'left', lw - size - 14);
    if (media.duration > 0) {
      const by = y + 88, frac = position() / media.duration;
      const bar = { x, y: by - 6, width: lw, height: 14 };
      box(x, by, lw, 3, 2, 'rgba(255,255,255,.18)');
      box(x, by, Math.max(3, lw * frac), 3, 2, '#fff');
      if (media.canSeek) hit['m-seek'] = bar;
      text(fmt(position()), x, by + 17, 9, ui.C.dim);
      text('-' + fmt(Math.max(0, media.duration - position())), x + lw, by + 17, 9, ui.C.dim, 400, 'right');
    }
    const cy = y + 134, cx = x + lw / 2;
    ui.iconBtn(cx - 46, cy, 14, 'm-prev', '⏮');
    ui.iconBtn(cx, cy, 18, 'm-toggle', media.playing ? '❚❚' : '▶', true);
    ui.iconBtn(cx + 46, cy, 14, 'm-next', '⏭');

    // Right: lines glide up; the current one is big and white, the others fade with distance.
    const rx = x + lw + 28, rw = width - lw - 28, mid = y + Math.min(height, 160) / 2 + 4, gap = 30;
    const idx = lyricIndex();
    lyricScroll += (Math.max(0, idx) - lyricScroll) * 0.14;
    ctx.save();
    ctx.beginPath(); ctx.rect(rx - 4, y - 4, rw + 8, Math.min(height, 160) + 8); ctx.clip();
    for (let n = Math.max(0, idx - 3); n < Math.min(lyrics.lines.length, idx + 5); n++) {
      const d = n - lyricScroll, ly = mid + d * gap;
      const cur = n === idx;
      ctx.globalAlpha = Math.max(0, 1 - Math.abs(d) * 0.32) * (cur ? 1 : 0.55);
      ctx.filter = cur ? 'none' : `blur(${Math.min(2.5, Math.abs(d) * 0.9).toFixed(1)}px)`;
      text(lyrics.lines[n].text || '♪', rx, ly, cur ? 16 : 13, '#fff', cur ? 700 : 600, 'left', rw);
      hit['m-line:' + n] = { x: rx, y: ly - 18, width: rw, height: 26 };
    }
    ctx.restore();
    if (message) text(message, x, y + 160, 9, ui.C.danger, 500, 'left', lw);
  }

  function drawDevices(content) {
    const { x, y, width } = content;
    text('Play on…', x, y + 12, 13, '#fff', 600);
    ui.btn({ x: x + width - 70, y: y, width: 70, height: 24 }, 'm-back', 'Back');
    if (!devices.length) text(message || 'No devices found. Open Spotify on the device first.', x, y + 46, 10, ui.C.dim, 400, 'left', width);
    const icon = { Computer: '🖥', Smartphone: '📱', Speaker: '🔊', TV: '📺' };
    devices.slice(0, 6).forEach((d, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const w = (width - 8) / 2;
      ui.btn({ x: x + col * (w + 8), y: y + 32 + row * 34, width: w, height: 28 }, 'm-dev:' + i, `${icon[d.type] || '♪'} ${d.name}`, { active: d.active });
    });
  }

  async function loadDevices() {
    message = '';
    const cfg = await window.robo.spotifyConfigGet();
    if (!cfg.connected) {
      if (!cfg.clientId) { message = 'Add a Spotify Client ID in Settings first'; return; }
      const r = await window.robo.spotifyConnect();
      if (!r.ok) { message = r.error; return; }
    }
    const r = await window.robo.spotifyDevices();
    devices = r.devices || [];
    if (!r.ok) message = r.error;
    window.robo.spotifyGetState().then(s => { spotify = s?.active ? s : null; }).catch(() => {});
  }

  async function click(x, y) {
    if (devices) {
      if (inside(x, y, hit['m-back'])) { devices = null; return true; }
      const i = ui.hitTest(x, y, 'm-dev:');
      if (i != null) {
        const r = await window.robo.spotifyTransfer(devices[Number(i)].id);
        message = r.ok ? '' : r.error;
        if (r.ok) devices = null;
        return true;
      }
      return false;
    }
    if (inside(x, y, hit['m-toggle'])) { window.robo.mediaControl('toggle'); media.playing = !media.playing; receivedAt = performance.now(); return true; }
    if (inside(x, y, hit['m-next'])) { window.robo.mediaControl('next'); return true; }
    if (inside(x, y, hit['m-prev'])) { window.robo.mediaControl('previous'); return true; }
    if (inside(x, y, hit['m-seek'])) {
      const b = hit['m-seek'];
      const sec = ((x - b.x) / b.width) * media.duration;
      window.robo.mediaControl('seek', sec);
      media.position = sec; receivedAt = performance.now();
      return true;
    }
    const line = ui.hitTest(x, y, 'm-line:');
    if (line !== null && media.canSeek && lyrics.lines[line]) { const sec = lyrics.lines[line].t; window.robo.mediaControl('seek', sec); media.position = sec; receivedAt = performance.now(); return true; }
    if (inside(x, y, hit['m-devices'])) { await loadDevices(); return true; }
    if (inside(x, y, hit['m-mute'])) { const v = window.roboVolume(); window.robo.volumeSet({ muted: !v.muted }); return true; }
    if (inside(x, y, hit['m-vol'])) { const b = hit['m-vol']; window.robo.volumeSet({ level: Math.round(100 * (x - b.x) / b.width) }); return true; }
    if (inside(x, y, hit['m-open'])) { window.robo.openUrl('spotify:'); return true; }
    return false;
  }

  function keydown(event) {
    if (event.key === ' ') { event.preventDefault(); window.robo.mediaControl('toggle'); return true; }
    if (event.key === 'ArrowRight') { window.robo.mediaControl('next'); return true; }
    if (event.key === 'ArrowLeft') { window.robo.mediaControl('previous'); return true; }
    return false;
  }

  // Average colour of the cover, for tinting the island (cached per image).
  const tintCache = new Map();
  function coverTint() {
    const img = coverImage(media.art || (spotify?.track?.name === media.title ? spotify?.track?.image_url : ''));
    if (!img) return null;
    if (!tintCache.has(img.src)) {
      const c = document.createElement('canvas'); c.width = c.height = 8;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, 8, 8);
      const d = g.getImageData(0, 0, 8, 8).data;
      let r = 0, gr = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; gr += d[i + 1]; b += d[i + 2]; }
      tintCache.set(img.src, [r, gr, b].map(v => Math.round(v / 64)));
      if (tintCache.size > 8) tintCache.delete(tintCache.keys().next().value);
    }
    return tintCache.get(img.src);
  }

  // For the Home dashboard.
  window.roboMedia = {
    state: () => media,
    drawCover,
    tint: coverTint,
    toggle: () => { window.robo.mediaControl('toggle'); media.playing = !media.playing; receivedAt = performance.now(); },
    lyrics: () => lyrics.lines,
    position
  };

  // Shown on the home screen and in the compact island.
  window.__roboHomeHint = () => media.active && media.playing ? `♫ ${media.title}${media.artist ? ' — ' + media.artist : ''}` : '';
  window.__roboCompactMedia = () => media.active && media.playing ? { title: (localStorage.getItem('robo:pill-lyrics') !== 'off' && lyricLine()) || media.title, artist: media.artist, draw: drawEqualizer } : null;

  // Robo bobs to the beat while something plays.
  window.__roboFx = () => {
    if (!media.active || !media.playing) return {};
    const t = performance.now() / 1000;
    const beat = Math.abs(Math.sin(t * Math.PI * 2)); // ~120 bpm
    return { dy: -beat * 2.2, sx: 1 + beat * 0.03, sy: 1 - beat * 0.03 };
  };

  window.roboViews.register('media', { height: () => (lyrics.lines.length ? 206 : 196), draw, click, keydown, enter: () => { devices = null; message = ''; } });
})();
