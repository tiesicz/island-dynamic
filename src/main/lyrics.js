'use strict';

// Synced song lyrics from LRCLIB (lrclib.net: free, no key). Only artist/title/album/duration are sent.
const { app, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const CACHE_DIR = path.join(app.getPath('userData'), 'lyrics');
const memory = new Map();

// "[01:23.45] line" -> [{ t: 83.45, text: 'line' }]
function parseLrc(lrc) {
  const out = [];
  for (const raw of String(lrc || '').split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    const text = raw.replace(/\[[^\]]*\]/g, '').trim();
    for (const m of stamps) out.push({ t: Number(m[1]) * 60 + Number(m[2]), text });
  }
  return out.sort((a, b) => a.t - b.t);
}

async function getLyrics({ artist = '', title = '', album = '', duration = 0 } = {}) {
  artist = String(artist).trim(); title = String(title).trim();
  if (!artist || !title) return { ok: true, lines: [] };
  const key = crypto.createHash('sha1').update(`${artist}|${title}`.toLowerCase()).digest('hex');
  if (memory.has(key)) return memory.get(key);
  const file = path.join(CACHE_DIR, key + '.json');
  try { const cached = JSON.parse(fs.readFileSync(file, 'utf8')); memory.set(key, cached); return cached; } catch {}

  const params = new URLSearchParams({ artist_name: artist, track_name: title });
  if (album) params.set('album_name', album);
  if (duration > 0) params.set('duration', String(Math.round(duration)));
  let result = { ok: true, lines: [], plain: '' };
  try {
    let res = await fetch(`https://lrclib.net/api/get?${params}`, { headers: { 'User-Agent': 'Robo-Island/0.1' }, signal: AbortSignal.timeout(8000) });
    if (res.status === 404) {
      // Fallback: search without album/duration (Spotify titles often carry " - Remastered" etc.)
      const q = new URLSearchParams({ artist_name: artist, track_name: title.replace(/\s+[-(].*$/, '') });
      res = await fetch(`https://lrclib.net/api/search?${q}`, { headers: { 'User-Agent': 'Robo-Island/0.1' }, signal: AbortSignal.timeout(8000) });
      const list = res.ok ? await res.json() : [];
      const hit = list.find(x => x.syncedLyrics) || list[0];
      if (hit) result = { ok: true, lines: parseLrc(hit.syncedLyrics), plain: hit.plainLyrics || '' };
    } else if (res.ok) {
      const data = await res.json();
      result = { ok: true, lines: parseLrc(data.syncedLyrics), plain: data.plainLyrics || '', instrumental: Boolean(data.instrumental) };
    } else {
      return { ok: false, lines: [], error: `LRCLIB ${res.status}` }; // not cached: may work later
    }
  } catch (err) {
    return { ok: false, lines: [], error: err.message };
  }
  memory.set(key, result);
  try { fs.mkdirSync(CACHE_DIR, { recursive: true }); fs.writeFileSync(file, JSON.stringify(result)); } catch {}
  return result;
}

function setupLyricsIPC() {
  ipcMain.handle('lyrics:get', (_e, track) => getLyrics(track));
}

module.exports = { setupLyricsIPC, parseLrc };
