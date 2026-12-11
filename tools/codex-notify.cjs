#!/usr/bin/env node
// Codex CLI notify program (config.toml: notify = ["node", "<path>/codex-notify.cjs"]).
// Codex passes one JSON argument when a turn completes; we forward it to the island as a Stop event.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let evt = {};
try { evt = JSON.parse(process.argv[process.argv.length - 1]); } catch { process.exit(0); }
if (evt.type && evt.type !== 'agent-turn-complete') process.exit(0);

let token = '';
try { token = fs.readFileSync(path.join(os.homedir(), '.island-dynamic', 'hook-token'), 'utf8').trim(); } catch { process.exit(0); }
const inputs = Array.isArray(evt['input-messages']) ? evt['input-messages'] : [];
const body = JSON.stringify({
  hook_event_name: 'Stop',
  source: 'codex',
  session_id: 'codex-' + (evt['thread-id'] || evt['turn-id'] || 'default'),
  cwd: evt.cwd || process.cwd(),
  prompt: String(inputs[inputs.length - 1] || ''),
  last_message: String(evt['last-assistant-message'] || '').slice(0, 300)
});
const req = http.request({ host: '127.0.0.1', port: 47824, path: '/hook', method: 'POST', timeout: 1500,
  headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), 'x-robo-token': token } },
  res => { res.resume(); res.on('end', () => process.exit(0)); });
req.on('error', () => process.exit(0));
req.on('timeout', () => { req.destroy(); process.exit(0); });
req.end(body);
