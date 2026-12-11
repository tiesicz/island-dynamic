'use strict';

// Optional Spotify Web API link, only for "play on another device" and cover art.
// Every user registers their own free Spotify app and enters its Client ID (no shared ID). Sign-in uses PKCE.
const { app, ipcMain, shell, safeStorage } = require('electron');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const FILE = path.join(app.getPath('userData'), 'spotify.json');
const REDIRECT = 'http://127.0.0.1:8888/callback';
const SCOPES = ['user-read-playback-state', 'user-modify-playback-state'];
const ID_PATTERN = /^[0-9a-f]{32}$/i;

// File: { clientId, session } where session is the safeStorage-encrypted token JSON.
let saved = {};
try { saved = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {}
let session = null; // { access, refresh, expires }
try { if (saved.session) session = JSON.parse(safeStorage.decryptString(Buffer.from(saved.session, 'base64'))); } catch {}

function persist() {
  const out = { clientId: saved.clientId || '' };
  // Without OS encryption the tokens stay in memory only (sign in again after a restart).
  if (session && safeStorage.isEncryptionAvailable()) out.session = safeStorage.encryptString(JSON.stringify(session)).toString('base64');
  try { fs.writeFileSync(FILE, JSON.stringify(out)); } catch {}
}

const b64url = buf => buf.toString('base64url');

async function tokenRequest(params) {
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: saved.clientId, ...params })
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (body.error === 'invalid_grant') { session = null; persist(); }
    throw new Error(body.error_description || body.error || `Spotify sign-in failed (${res.status})`);
  }
  session = { access: body.access_token, refresh: body.refresh_token || session?.refresh, expires: Date.now() + (body.expires_in || 3600) * 1000 };
  persist();
}

async function api(route, init = {}) {
  if (!session) throw new Error('Not connected');
  if (Date.now() > session.expires - 60000) await tokenRequest({ grant_type: 'refresh_token', refresh_token: session.refresh });
  const res = await fetch('https://api.spotify.com/v1' + route, { ...init, headers: { Authorization: `Bearer ${session.access}`, 'Content-Type': 'application/json' } });
  if (res.status === 204) return null;
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error?.message || `Spotify error ${res.status}`);
  return body;
}

// Opens the browser for sign-in and waits up to 3 minutes for the redirect on 127.0.0.1:8888.
let signingIn = null;
function connect() {
  if (session) return Promise.resolve({ ok: true });
  if (!ID_PATTERN.test(saved.clientId || '')) return Promise.resolve({ ok: false, error: 'Set your Spotify Client ID in Settings first' });
  signingIn ??= new Promise(resolve => {
    const verifier = b64url(crypto.randomBytes(48));
    const state = b64url(crypto.randomBytes(16));
    const done = result => { clearTimeout(timer); server.close(); signingIn = null; resolve(result); };
    const server = http.createServer(async (req, res) => {
      const url = new URL(req.url, REDIRECT);
      if (url.pathname !== '/callback') { res.writeHead(404).end(); return; }
      const code = url.searchParams.get('code');
      const ok = code && url.searchParams.get('state') === state;
      try {
        if (!ok) throw new Error(url.searchParams.get('error') || 'Sign-in was cancelled');
        await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, code_verifier: verifier });
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end('<body style="font:16px system-ui;background:#000;color:#fff;text-align:center;padding:60px">Spotify is linked. You can close this tab.</body>');
        done({ ok: true });
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Sign-in failed');
        done({ ok: false, error: err.message });
      }
    });
    const timer = setTimeout(() => done({ ok: false, error: 'Sign-in timed out' }), 180000);
    server.on('error', err => done({ ok: false, error: err.code === 'EADDRINUSE' ? 'Port 8888 is busy' : err.message }));
    server.listen(8888, '127.0.0.1', () => {
      const auth = new URL('https://accounts.spotify.com/authorize');
      auth.search = new URLSearchParams({
        client_id: saved.clientId, response_type: 'code', redirect_uri: REDIRECT, scope: SCOPES.join(' '), state,
        code_challenge_method: 'S256', code_challenge: b64url(crypto.createHash('sha256').update(verifier).digest())
      });
      shell.openExternal(auth.toString()).catch(err => done({ ok: false, error: err.message }));
    });
  });
  return signingIn;
}

const wrap = fn => async (_e, arg) => { try { return { ok: true, ...(await fn(arg)) }; } catch (err) { return { ok: false, error: err.message }; } };

function setupSpotifyIPC() {
  ipcMain.handle('spotify:connect', () => connect());
  ipcMain.handle('spotify:get-state', wrap(async () => {
    const p = session ? await api('/me/player') : null;
    if (!p?.item) return { active: false };
    const art = (p.item.album?.images || p.item.images || [])[0]?.url || '';
    return { active: true, playing: p.is_playing, track: { name: p.item.name, artist: (p.item.artists || []).map(a => a.name).join(', '), image_url: art } };
  }));
  ipcMain.handle('spotify:devices', wrap(async () => {
    const list = (await api('/me/player/devices'))?.devices || [];
    return { devices: list.filter(d => d.id && !d.is_restricted).map(d => ({ id: d.id, name: d.name, type: d.type, active: d.is_active })) };
  }));
  ipcMain.handle('spotify:transfer', wrap(async id => {
    try { await api('/me/player', { method: 'PUT', body: JSON.stringify({ device_ids: [String(id)], play: true }) }); }
    catch (err) { throw new Error(/premium/i.test(err.message) ? 'Spotify Premium is needed to switch devices' : err.message); }
    return {};
  }));
  ipcMain.handle('spotify:disconnect', () => { session = null; persist(); return { ok: true }; });
  ipcMain.handle('spotify:config-get', () => ({ clientId: saved.clientId || '', redirectUri: REDIRECT, connected: Boolean(session) }));
  ipcMain.handle('spotify:config-set', (_e, { clientId } = {}) => {
    const id = String(clientId || '').trim();
    if (id && !ID_PATTERN.test(id)) return { ok: false, error: 'The Client ID has 32 characters (0-9, a-f)' };
    if (id !== saved.clientId) session = null;
    saved.clientId = id;
    persist();
    return { ok: true };
  });
}

module.exports = { setupSpotifyIPC };
