// Island-wide extras: Robo colour, what the resting island shows, battery warning, own links,
// and the compact-status chain (first provider that returns something wins).
(function islandExtras() {
  'use strict';

  const pref = (key, fallback) => localStorage.getItem('robo:' + key) || fallback;

  // ---- Compact status chain ------------------------------------------------
  const providers = []; // { priority, fn }
  window.roboStatus = {
    add(priority, fn) { providers.push({ priority, fn }); providers.sort((a, b) => a.priority - b.priority); }
  };
  window.__roboCompactStatus = () => {
    for (const p of providers) {
      try { const s = p.fn(); if (s) return s; } catch {}
    }
    return null;
  };

  // ---- Robo colour -----------------------------------------------------------
  window.ROBO_EYE_COLORS = { white: '#ffffff', mint: '#b9f6ca', sky: '#8fd3ff', pink: '#ffb3d9', amber: '#ffd166' };
  window.__roboLook = () => ({ eye: window.ROBO_EYE_COLORS[pref('eye', 'white')] || '#ffffff' });

  // ---- System stats + battery -----------------------------------------------
  let stats = null;
  let battery = null;
  async function poll() {
    try { stats = await window.robo.systemStats(); } catch {}
  }
  setInterval(poll, 3000); poll();
  navigator.getBattery?.().then(b => {
    const update = () => { battery = { level: Math.round(b.level * 100), charging: b.charging }; };
    update();
    b.addEventListener('levelchange', update);
    b.addEventListener('chargingchange', update);
  }).catch(() => {});

  window.roboStatus.add(30, () => {
    if (pref('battery', 'on') === 'off') return null;
    if (!battery || battery.charging || battery.level > 15 || battery.level === 100) return null;
    return { text: `Battery low · ${battery.level}%`, color: battery.level <= 7 ? '#ff6b6b' : '#ffb347' };
  });

  // ---- Resting island content (eyes | clock | stats) --------------------------
  window.__roboRestMode = () => pref('rest', 'eyes');
  window.__roboRestSize = (m, size) => {
    if (m !== 'rest') return size;
    const mode = pref('rest', 'eyes');
    if (mode === 'stats') return { ...size, width: 176 };
    if (mode === 'clock') return { ...size, width: 128 };
    return size;
  };
  // Returns true when it drew something instead of the eyes.
  window.__roboDrawRest = (cx, cy) => {
    const mode = pref('rest', 'eyes');
    if (mode === 'clock') {
      text(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), cx, cy + 5, 13, '#fff', 600, 'center');
      return true;
    }
    if (mode === 'stats' && stats) {
      const parts = [`CPU ${stats.cpu}%`, `RAM ${stats.ram}%`];
      if (battery && battery.level < 100) parts.push(`${battery.charging ? '⚡' : '▮'}${battery.level}%`);
      text(parts.join('  '), cx, cy + 4, 10, '#dce4da', 600, 'center');
      return true;
    }
    return false;
  };

  // ---- Volume HUD ------------------------------------------------------------
  let volume = null, volumeShownAt = 0;
  window.robo.onVolume?.(v => {
    const changed = volume && (v.level !== volume.level || v.muted !== volume.muted);
    volume = v;
    if (changed && pref('volume-hud', 'on') !== 'off') { volumeShownAt = performance.now(); window.__roboPeek?.(1600); }
  });
  window.robo.volumeGet?.().then(v => { if (v && v.level != null) volume = v; }).catch(() => {});
  window.roboVolume = () => volume;
  window.roboSystem = () => ({ stats, battery });
  window.roboStatus.add(5, () => {
    if (!volume || performance.now() - volumeShownAt > 1600) return null;
    const bars = Math.round(volume.level / 10);
    return { text: `${volume.muted ? '🔇' : '🔊'} ${'▮'.repeat(bars)}${'▯'.repeat(10 - bars)} ${volume.level}%`, color: '#dce4da' };
  });

  // ---- Window prefs + clipboard switch on start ------------------------------
  window.robo.setIslandStyle(pref('style', 'attached'));
  window.robo.setIslandScale(Number(pref('scale', '1')));
  if (pref('clipboard', 'on') === 'off') window.robo.clipboardWatch(false);

  // ---- Own links on Home (up to 4) -------------------------------------------
  window.roboLinks = {
    get() { try { return JSON.parse(pref('links', '[]')).slice(0, 4); } catch { return []; } },
    set(list) { localStorage.setItem('robo:links', JSON.stringify(list.slice(0, 4))); }
  };
})();
