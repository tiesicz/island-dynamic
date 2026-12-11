'use strict';

// Local hook receiver for Claude Code (and compatible agents). Listens on 127.0.0.1 only and requires a token
// that tools/claude-hook.cjs reads from ~/.island-dynamic/hook-token.
const { ipcMain, BrowserWindow, clipboard, Notification } = require('electron');
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const PORT = 47824;
const TOKEN_DIR = path.join(os.homedir(), '.island-dynamic');
const TOKEN_FILE = path.join(TOKEN_DIR, 'hook-token');
// Stable copy of tools/ for the Claude/Codex config: the portable exe unpacks to a new temp folder each start.
const TOOLS_DIR = path.join(TOKEN_DIR, 'tools');
function installTools() {
  const src = path.join(__dirname, '..', '..', 'tools');
  try {
    fs.mkdirSync(TOOLS_DIR, { recursive: true });
    for (const f of ['claude-hook.cjs', 'claude-statusline.cjs', 'codex-notify.cjs']) fs.copyFileSync(path.join(src, f), path.join(TOOLS_DIR, f));
  } catch {}
}
const PERMISSION_TIMEOUT_MS = 55000;

const sessions = new Map(); // session_id -> session
const waiting = new Map();  // permission id -> { resolve, timer, sessionId }
let server = null;
let token = '';
let serverError = '';

function loadToken() {
  try {
    const t = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
    if (t.length >= 32) return t;
  } catch {}
  const t = crypto.randomBytes(24).toString('hex');
  fs.mkdirSync(TOKEN_DIR, { recursive: true });
  fs.writeFileSync(TOKEN_FILE, t, { encoding: 'utf8', mode: 0o600 });
  return t;
}

function summarizeTool(name, input = {}) {
  const target = input.file_path || input.path || input.command || input.pattern || input.url || input.description || '';
  return String(target).replace(/\s+/g, ' ').slice(0, 140);
}

let limits = null; // latest { five_hour, seven_day, at } from the statusline tool

function handleStatus(u) {
  const pick = v => (v && Number.isFinite(v.used) ? { used: v.used, resets_at: v.resets_at || null } : null);
  if (u.five_hour || u.seven_day) limits = { five_hour: pick(u.five_hour), seven_day: pick(u.seven_day), at: Date.now() };
  const s = sessions.get(String(u.session_id || ''));
  if (s) { s.model = String(u.model || '').slice(0, 40); s.context = Number.isFinite(u.context) ? u.context : null; }
  broadcast();
}

function publicState() {
  return {
    port: PORT,
    error: serverError,
    limits,
    sessions: [...sessions.values()].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 8)
  };
}

function broadcast() {
  const state = publicState();
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('monitor:state', state);
  }
}

function notify(title, body) {
  try { if (Notification.isSupported()) new Notification({ title, body, silent: true }).show(); } catch {}
}

// Returns a value for the hook's stdout (only for PermissionRequest), else null.
function handleEvent(evt) {
  const id = String(evt.session_id || 'default');
  const name = evt.hook_event_name;
  const s = sessions.get(id) || { id, cwd: evt.cwd || '', project: path.basename(evt.cwd || '') || 'session', status: 'idle', activity: [], startedAt: Date.now() };
  s.updatedAt = Date.now();
  if (evt.cwd) { s.cwd = evt.cwd; s.project = path.basename(evt.cwd); }
  const log = line => { s.activity = [line, ...s.activity].slice(0, 6); };

  switch (name) {
    case 'SessionStart': s.status = 'idle'; log('Session started'); break;
    case 'UserPromptSubmit': s.status = 'busy'; s.prompt = String(evt.prompt || '').slice(0, 200); s.error = ''; log('› ' + s.prompt); break;
    case 'PreToolUse': s.status = 'busy'; s.tool = evt.tool_name; log(`${evt.tool_name} ${summarizeTool(evt.tool_name, evt.tool_input)}`); break;
    case 'PostToolUse': s.status = 'busy'; if (evt.tool_response?.is_error || evt.tool_response?.error) { s.error = `${evt.tool_name} failed`; } break;
    case 'Notification': s.status = s.pending ? 'waiting' : s.status; if (evt.message) log('! ' + evt.message); break;
    case 'Stop': case 'SubagentStop':
      if (name === 'Stop') {
        s.status = s.error ? 'error' : 'done'; s.pending = null;
        if (evt.source === 'codex') { s.agent = 'Codex'; if (evt.prompt) s.prompt = String(evt.prompt).slice(0, 200); if (evt.last_message) log('✓ ' + String(evt.last_message).replace(/\s+/g, ' ').slice(0, 140)); }
        notify(`${s.project}: done`, s.prompt || 'Finished');
      }
      break;
    case 'SessionEnd': sessions.delete(id); broadcast(); return null;
    case 'PermissionRequest': {
      const permId = crypto.randomBytes(6).toString('hex');
      s.status = 'waiting';
      s.pending = { id: permId, tool: evt.tool_name, detail: summarizeTool(evt.tool_name, evt.tool_input) };
      log(`? ${evt.tool_name} ${s.pending.detail}`);
      sessions.set(id, s);
      broadcast();
      notify(`${s.project} needs permission`, `${evt.tool_name}: ${s.pending.detail}`);
      return new Promise(resolve => {
        const timer = setTimeout(() => finishPermission(permId, null), PERMISSION_TIMEOUT_MS);
        waiting.set(permId, { resolve, timer, sessionId: id });
      });
    }
    default: break;
  }
  sessions.set(id, s);
  broadcast();
  return null;
}

// decision: 'allow' | 'deny' | null (null = let Claude Code ask in the terminal as usual)
function finishPermission(permId, decision) {
  const w = waiting.get(permId);
  if (!w) return false;
  waiting.delete(permId);
  clearTimeout(w.timer);
  const s = sessions.get(w.sessionId);
  if (s && s.pending?.id === permId) { s.pending = null; s.status = 'busy'; s.updatedAt = Date.now(); }
  broadcast();
  w.resolve(decision ? { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: decision, ...(decision === 'deny' ? { message: 'Denied from Island Dynamic island' } : {}) } } } : null);
  return true;
}

function startServer() {
  token = loadToken();
  server = http.createServer((req, res) => {
    if (req.method !== 'POST' || (req.url !== '/hook' && req.url !== '/status')) { res.writeHead(404); res.end(); return; }
    const given = String(req.headers['x-robo-token'] || '');
    if (given.length !== token.length || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(token))) { res.writeHead(403); res.end(); return; }
    let body = '';
    req.on('data', chunk => { body += chunk; if (body.length > 1e6) req.destroy(); });
    req.on('end', async () => {
      try {
        const data = JSON.parse(body || '{}');
        const out = req.url === '/status' ? handleStatus(data) : await handleEvent(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(out ? JSON.stringify(out) : '');
      } catch {
        res.writeHead(400); res.end();
      }
    });
  });
  server.on('error', err => { serverError = err.code === 'EADDRINUSE' ? `Port ${PORT} is in use by another app` : err.message; broadcast(); });
  server.listen(PORT, '127.0.0.1');
}

function hookConfig() {
  const tools = TOOLS_DIR.replace(/\\/g, '/');
  const script = tools + '/claude-hook.cjs';
  const cmd = { type: 'command', command: `node "${script}"` };
  const events = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'Notification', 'Stop', 'SessionEnd'];
  const hooks = Object.fromEntries(events.map(e => [e, [{ hooks: [cmd] }]]));
  hooks.PermissionRequest = [{ hooks: [{ ...cmd, timeout: 60 }] }];
  return { hooks, statusLine: { type: 'command', command: `node "${tools}/claude-statusline.cjs"` } };
}

function setupMonitorIPC() {
  installTools();
  startServer();
  ipcMain.handle('monitor:get', () => publicState());
  ipcMain.handle('monitor:decide', (_e, { id, decision } = {}) => ({ ok: finishPermission(String(id), ['allow', 'deny'].includes(decision) ? decision : null) }));
  ipcMain.handle('monitor:dismiss', (_e, id) => { sessions.delete(String(id)); broadcast(); return { ok: true }; });
  ipcMain.handle('monitor:copy-config', () => { clipboard.writeText(JSON.stringify(hookConfig(), null, 2)); return { ok: true }; });
  ipcMain.handle('monitor:copy-codex', () => {
    const script = path.join(TOOLS_DIR, 'codex-notify.cjs').replace(/\\/g, '/');
    clipboard.writeText(`notify = ["node", "${script}"]`);
    return { ok: true };
  });
}

function stopMonitor() {
  for (const id of [...waiting.keys()]) finishPermission(id, null);
  try { server?.close(); } catch {}
}

module.exports = { hookConfig, TOOLS_DIR, setupMonitorIPC, stopMonitor, handleEvent, handleStatus, finishPermission, publicState };
