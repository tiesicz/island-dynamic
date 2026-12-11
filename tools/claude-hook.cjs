#!/usr/bin/env node
// Claude Code hook: forwards the hook JSON (stdin) to the Island Dynamic island on 127.0.0.1:47824.
// Never blocks Claude: any failure exits 0 with no output, so Claude Code behaves as if no hook ran.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', c => { input += c; });
process.stdin.on('end', () => {
  let token = '';
  try { token = fs.readFileSync(path.join(os.homedir(), '.island-dynamic', 'hook-token'), 'utf8').trim(); } catch { process.exit(0); }
  const isPermission = /"hook_event_name"\s*:\s*"PermissionRequest"/.test(input);
  const req = http.request({
    host: '127.0.0.1', port: 47824, path: '/hook', method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-robo-token': token, 'Content-Length': Buffer.byteLength(input) },
    timeout: isPermission ? 58000 : 1500
  }, res => {
    let out = '';
    res.on('data', c => { out += c; });
    res.on('end', () => { if (res.statusCode === 200 && out.trim()) process.stdout.write(out); process.exit(0); });
  });
  req.on('error', () => process.exit(0));
  req.on('timeout', () => { req.destroy(); process.exit(0); });
  req.end(input);
});
