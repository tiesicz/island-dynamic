'use strict';

// One-click connect / disconnect for Claude Code (hooks + statusLine in ~/.claude/settings.json)
// and Codex (notify in ~/.codex/config.toml). Every write makes a timestamped backup first.
const { ipcMain } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { hookConfig, TOOLS_DIR } = require('./ai-monitor.js');

const CLAUDE_FILE = path.join(os.homedir(), '.claude', 'settings.json');
const CODEX_FILE = path.join(os.homedir(), '.codex', 'config.toml');
const OURS = /claude-hook\.cjs|claude-statusline\.cjs|codex-notify\.cjs/;

const isOurs = entry => (entry?.hooks || []).some(h => OURS.test(h?.command || ''));

// Pure: settings object -> new settings object with our hooks (others untouched).
function addClaude(settings, ours) {
  const out = { ...settings, hooks: { ...(settings.hooks || {}) } };
  for (const [event, entries] of Object.entries(ours.hooks)) {
    out.hooks[event] = [...(out.hooks[event] || []).filter(e => !isOurs(e)), ...entries];
  }
  const keptStatusLine = Boolean(settings.statusLine && !OURS.test(settings.statusLine.command || ''));
  if (!keptStatusLine) out.statusLine = ours.statusLine;
  return { settings: out, keptStatusLine };
}

function removeClaude(settings) {
  const out = { ...settings, hooks: { ...(settings.hooks || {}) } };
  for (const event of Object.keys(out.hooks)) {
    out.hooks[event] = out.hooks[event].filter(e => !isOurs(e));
    if (!out.hooks[event].length) delete out.hooks[event];
  }
  if (!Object.keys(out.hooks).length) delete out.hooks;
  if (OURS.test(out.statusLine?.command || '')) delete out.statusLine;
  return out;
}

// Pure: TOML text -> text with our notify line. Top-level keys must come before any [table].
function addCodex(toml, line) {
  if (toml.includes('codex-notify.cjs')) return { toml };
  if (/^\s*notify\s*=/m.test(toml.split(/^\s*\[/m)[0])) return { error: 'Codex already has a notify program. Add Island Dynamic by hand or remove the old one.' };
  return { toml: `${line}\n${toml}` };
}
const removeCodex = toml => toml.split(/\r?\n/).filter(l => !l.includes('codex-notify.cjs')).join('\n');

function backup(file) {
  if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.bak-${new Date().toISOString().replace(/[:.]/g, '-')}`);
}

function readClaude() {
  if (!fs.existsSync(CLAUDE_FILE)) return {};
  const raw = fs.readFileSync(CLAUDE_FILE, 'utf8');
  if (!raw.trim()) return {};
  return JSON.parse(raw); // throws on broken JSON: we never overwrite a file we can't read
}
const readCodex = () => (fs.existsSync(CODEX_FILE) ? fs.readFileSync(CODEX_FILE, 'utf8') : '');
const codexLine = () => `notify = ["node", "${path.join(TOOLS_DIR, 'codex-notify.cjs').replace(/\\/g, '/')}"]`;

function status() {
  let claude = false, claudeError = '';
  try { claude = Object.values(readClaude().hooks || {}).some(list => list.some(isOurs)); } catch { claudeError = 'settings.json is not valid JSON'; }
  return { claude, claudeError, codex: readCodex().includes('codex-notify.cjs'), claudeFile: CLAUDE_FILE, codexFile: CODEX_FILE };
}

function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  backup(file);
  fs.writeFileSync(file, text);
}

function setupConnectionsIPC() {
  const safe = fn => () => { try { return { ok: true, ...fn(), status: status() }; } catch (err) { return { ok: false, error: err.message, status: status() }; } };
  ipcMain.handle('connections:status', () => status());
  ipcMain.handle('connections:claude-on', safe(() => {
    const { settings, keptStatusLine } = addClaude(readClaude(), hookConfig());
    write(CLAUDE_FILE, JSON.stringify(settings, null, 2));
    return { note: keptStatusLine ? 'Your own statusLine was kept, so the 5-hour limit bar stays empty.' : '' };
  }));
  ipcMain.handle('connections:claude-off', safe(() => { write(CLAUDE_FILE, JSON.stringify(removeClaude(readClaude()), null, 2)); return {}; }));
  ipcMain.handle('connections:codex-on', safe(() => {
    const r = addCodex(readCodex(), codexLine());
    if (r.error) throw new Error(r.error);
    if (r.toml !== readCodex()) write(CODEX_FILE, r.toml);
    return {};
  }));
  ipcMain.handle('connections:codex-off', safe(() => { write(CODEX_FILE, removeCodex(readCodex())); return {}; }));
}

module.exports = { setupConnectionsIPC, _test: { addClaude, removeClaude, addCodex, removeCodex } };
