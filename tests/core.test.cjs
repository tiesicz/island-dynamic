'use strict';
// Run: npm test. Stubs the electron module so main-process logic runs in plain Node.
const test = require('node:test');
const assert = require('node:assert');
const Module = require('node:module');

const sent = [];
const electronStub = {
  ipcMain: { handle() {}, on() {} },
  BrowserWindow: { getAllWindows: () => [{ isDestroyed: () => false, webContents: { send: (ch, data) => sent.push([ch, data]) } }] },
  Notification: { isSupported: () => false },
  clipboard: { writeText() {} },
  dialog: {}, shell: {},
  app: { getPath: () => require('node:os').tmpdir() }
};
const origLoad = Module._load;
Module._load = function (request, ...rest) {
  if (request === 'electron') return electronStub;
  return origLoad.call(this, request, ...rest);
};

const monitor = require('../src/main/ai-monitor.js');
const project = require('../src/main/project.js');

test('monitor tracks a session through prompt, tool and stop', () => {
  monitor.handleEvent({ hook_event_name: 'UserPromptSubmit', session_id: 'a', cwd: 'C:\\code\\shop', prompt: 'fix tests' });
  monitor.handleEvent({ hook_event_name: 'PreToolUse', session_id: 'a', tool_name: 'Edit', tool_input: { file_path: 'x.js' } });
  let s = monitor.publicState().sessions.find(x => x.id === 'a');
  assert.equal(s.project, 'shop');
  assert.equal(s.status, 'busy');
  assert.match(s.activity[0], /Edit x\.js/);
  monitor.handleEvent({ hook_event_name: 'Stop', session_id: 'a' });
  s = monitor.publicState().sessions.find(x => x.id === 'a');
  assert.equal(s.status, 'done');
});

test('permission request resolves with the island decision', async () => {
  const pending = monitor.handleEvent({ hook_event_name: 'PermissionRequest', session_id: 'b', tool_name: 'Bash', tool_input: { command: 'npm i' } });
  const s = monitor.publicState().sessions.find(x => x.id === 'b');
  assert.equal(s.status, 'waiting');
  assert.ok(monitor.finishPermission(s.pending.id, 'allow'));
  const out = await pending;
  assert.equal(out.hookSpecificOutput.decision.behavior, 'allow');
  assert.equal(monitor.finishPermission(s.pending?.id || 'gone', 'deny'), false);
});

test('permission with no decision returns null (Claude asks as usual)', async () => {
  const pending = monitor.handleEvent({ hook_event_name: 'PermissionRequest', session_id: 'c', tool_name: 'Bash', tool_input: { command: 'rm x' } });
  const id = monitor.publicState().sessions.find(x => x.id === 'c').pending.id;
  monitor.finishPermission(id, null);
  assert.equal(await pending, null);
});

test('project search ranks filename matches above content matches', () => {
  const mk = (rel, text) => ({ rel, text, lower: text.toLowerCase() });
  project._test.setFiles([
    mk('src/util.js', 'const spotify = 1;\nspotify();'),
    mk('src/spotify.js', 'export {}'),
    mk('README.md', 'nothing here')
  ]);
  const r = project._test.search('spotify');
  assert.equal(r[0].rel, 'src/spotify.js');
  assert.equal(r[1].rel, 'src/util.js');
  assert.equal(r[1].line, 1);
  assert.equal(r.length, 2);
});

test('LRC parser handles multiple stamps and sorts by time', () => {
  const { parseLrc } = require('../src/main/lyrics.js');
  const lines = parseLrc('[00:10.50]b\n[00:02.00][00:20.00]a\nno stamp');
  assert.deepEqual(lines.map(l => [l.t, l.text]), [[2, 'a'], [10.5, 'b'], [20, 'a']]);
});

test('Buddy image is attached in each provider format', () => {
  const { attachImage } = require('../src/main/ai.js');
  const mk = () => [{ role: 'system', content: 's' }, { role: 'user', content: 'what?' }];
  let m = mk(); attachImage('ollama', m, 'B64'); assert.deepEqual(m[1].images, ['B64']);
  m = mk(); attachImage('openai', m, 'B64'); assert.equal(m[1].content[1].image_url.url, 'data:image/jpeg;base64,B64');
  m = mk(); attachImage('anthropic', m, 'B64'); assert.equal(m[1].content[0].source.data, 'B64'); assert.equal(m[1].content[1].text, 'what?');
  assert.equal(m[0].content, 's');
});

test('iCal: folded lines, all-day, weekly rule with BYDAY and EXDATE', () => {
  const { parseIcal, occurrences, nextEvent } = require('../src/main/today.js')._test;
  const ics = [
    'BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'SUMMARY:Stand', ' up', 'DTSTART:20261207T090000', 'DTEND:20261207T091500',
    'RRULE:FREQ=WEEKLY;BYDAY=MO,WE', 'EXDATE:20261209T090000', 'END:VEVENT',
    'BEGIN:VEVENT', 'SUMMARY:Holiday', 'DTSTART;VALUE=DATE:20261225', 'END:VEVENT', 'END:VCALENDAR'
  ].join('\r\n');
  const [standup, holiday] = parseIcal(ics);
  assert.equal(standup.title, 'Standup');
  assert.equal(holiday.allDay, true);
  const week = occurrences(standup, new Date(2026, 11, 7).getTime(), new Date(2026, 11, 14).getTime());
  assert.deepEqual(week.map(t => new Date(t).getDate()), [7]); // Wed 9th is excluded
  const later = occurrences(standup, new Date(2030, 0, 1).getTime(), new Date(2030, 0, 8).getTime());
  assert.equal(later.length, 2); // old weekly series still reaches 2030
  assert.equal(nextEvent([holiday], new Date(2026, 11, 24, 12).getTime()).title, 'Holiday');
});

test('Claude/Codex connect keeps other settings and is reversible', () => {
  const { addClaude, removeClaude, addCodex, removeCodex } = require('../src/main/connections.js')._test;
  const ours = { hooks: { Stop: [{ hooks: [{ type: 'command', command: 'node "x/claude-hook.cjs"' }] }] }, statusLine: { type: 'command', command: 'node "x/claude-statusline.cjs"' } };
  const mine = { model: 'opus', hooks: { Stop: [{ hooks: [{ type: 'command', command: 'say done' }] }] }, statusLine: { type: 'command', command: 'my-line' } };
  const { settings, keptStatusLine } = addClaude(mine, ours);
  assert.equal(settings.hooks.Stop.length, 2);
  assert.equal(settings.statusLine.command, 'my-line');
  assert.equal(keptStatusLine, true);
  assert.equal(addClaude(settings, ours).settings.hooks.Stop.length, 2); // connecting twice adds nothing
  assert.deepEqual(removeClaude(settings), mine);
  const toml = 'model = "o3"\n[tui]\nnotify = true';
  const added = addCodex(toml, 'notify = ["node", "c/codex-notify.cjs"]').toml;
  assert.match(added, /^notify = \["node"/);
  assert.equal(removeCodex(added), toml);
  assert.ok(addCodex('notify = ["other"]\n', 'x').error);
});

test('API keys are cleaned of quotes, spaces and Bearer prefix', () => {
  const Module = require('node:module');
  const orig = Module._load;
  Module._load = (req, ...a) => (req === 'electron' ? { app: { getPath: () => require('node:os').tmpdir() }, ipcMain: {}, safeStorage: {} } : orig(req, ...a));
  try {
    const { cleanKey } = require('../src/main/ai.js');
    assert.equal(cleanKey(' "Bearer sk-abc123"\n'), 'sk-abc123');
    assert.equal(cleanKey('sk-ab c\t1'), 'sk-abc1');
  } finally { Module._load = orig; }
});
