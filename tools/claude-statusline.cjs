#!/usr/bin/env node
// statusLine command for Claude Code. Prints one short line for the terminal and forwards the usage numbers
// (5-hour and weekly limit, context fill, model) to Island Dynamic on 127.0.0.1:47824. Harmless if the island is off.
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { request } = require('node:http');

const round = v => (typeof v === 'number' && isFinite(v) ? Math.round(v) : null);
const limit = l => (l ? { used: round(l.used_percentage), resets_at: l.resets_at ?? null } : null);

function summarize(info) {
  return {
    session_id: String(info.session_id ?? ''),
    model: info.model?.display_name ?? info.model?.id ?? '',
    context: round(info.context_window?.used_percentage),
    five_hour: limit(info.rate_limits?.five_hour),
    seven_day: limit(info.rate_limits?.seven_day)
  };
}

function line(u) {
  const bits = [u.model || 'Claude'];
  if (u.five_hour?.used != null) bits.push(`5h ${u.five_hour.used}%`);
  if (u.seven_day?.used != null) bits.push(`week ${u.seven_day.used}%`);
  if (u.context != null) bits.push(`context ${u.context}%`);
  return bits.join(' · ');
}

function forward(u) {
  let token;
  try { token = fs.readFileSync(path.join(os.homedir(), '.island-dynamic', 'hook-token'), 'utf8').trim(); } catch { return; }
  const payload = Buffer.from(JSON.stringify(u));
  const req = request({
    host: '127.0.0.1', port: 47824, path: '/status', method: 'POST', timeout: 800,
    headers: { 'Content-Type': 'application/json', 'Content-Length': payload.length, 'x-robo-token': token }
  });
  req.on('error', () => {});
  req.on('timeout', () => req.destroy());
  req.end(payload);
}

const chunks = [];
process.stdin.on('data', c => chunks.push(c));
process.stdin.on('end', () => {
  let info = {};
  try { info = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch {}
  const usage = summarize(info);
  console.log(line(usage));
  forward(usage);
});
