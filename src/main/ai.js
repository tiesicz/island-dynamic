'use strict';

const { app, ipcMain, safeStorage } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const AI_SETTINGS_FILE = path.join(app.getPath('userData'), 'robo-ai-settings.json');
const CHAT_HISTORY_FILE = path.join(app.getPath('userData'), 'robo-chat-history.json');

// One entry per provider. kind: 'ollama' | 'openai' (OpenAI-compatible /chat/completions) | 'anthropic'.
const PROVIDERS = {
  ollama: { label: 'Ollama', kind: 'ollama', url: 'http://localhost:11434', model: 'llama3', models: ['llama3', 'llama3.1', 'qwen2.5-coder', 'mistral'] },
  lmstudio: { label: 'LM Studio', kind: 'openai', url: 'http://localhost:1234/v1', model: 'local-model', models: ['local-model'] },
  deepseek: { label: 'DeepSeek', kind: 'openai', url: 'https://api.deepseek.com/v1', model: 'deepseek-chat', models: ['deepseek-chat', 'deepseek-reasoner'], key: true },
  openai: { label: 'OpenAI', kind: 'openai', url: 'https://api.openai.com/v1', model: 'gpt-4o-mini', models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'], key: true },
  anthropic: { label: 'Anthropic', kind: 'anthropic', url: 'https://api.anthropic.com/v1', model: 'claude-sonnet-5-5', models: ['claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-5-5'], key: true }
};

const SYSTEM_PROMPT = 'You are Robo, a friendly AI assistant living inside a Dynamic Island on Windows. Keep your answers concise, helpful, and clear.';

function encryptString(value) {
  if (!value) return '';
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Secure storage is not available on this PC; key not saved.');
  return safeStorage.encryptString(value).toString('base64');
}

function decryptString(value) {
  if (!value) return '';
  try { return safeStorage.decryptString(Buffer.from(value, 'base64')); } catch { return ''; }
}

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
}

function loadSettings() {
  const s = { provider: 'ollama', ...readJson(AI_SETTINGS_FILE, {}) };
  for (const [id, p] of Object.entries(PROVIDERS)) {
    if (!s[id + 'Url']) s[id + 'Url'] = p.url;
    if (!s[id + 'Model']) s[id + 'Model'] = p.model;
  }
  if (!PROVIDERS[s.provider]) s.provider = 'ollama';
  return s;
}

function getPublicSettings() {
  const s = loadSettings();
  const providers = {};
  for (const [id, p] of Object.entries(PROVIDERS)) {
    providers[id] = {
      label: p.label, needsKey: Boolean(p.key), models: p.models,
      url: s[id + 'Url'], model: s[id + 'Model'], hasKey: Boolean(s[id + 'KeyEncrypted'])
    };
  }
  return { provider: s.provider, providers };
}

// Up to 4 separate chats; chat 0 keeps the original file name.
const chatFile = slot => (slot ? CHAT_HISTORY_FILE.replace('.json', `-${slot}.json`) : CHAT_HISTORY_FILE);
const validSlot = slot => (Number.isInteger(slot) && slot >= 0 && slot < 4 ? slot : 0);
function loadChatHistory(slot = 0) { return readJson(chatFile(validSlot(slot)), []); }
function saveChatHistory(history, slot = 0) { writeJson(chatFile(validSlot(slot)), history.slice(-50)); }

async function apiError(res, label) {
  const data = await res.json().catch(() => ({}));
  return new Error(data.error?.message || data.error || `${label} error (${res.status})`);
}

// Puts a base64 JPEG on the last (user) message in each provider's format.
function attachImage(kind, messages, image) {
  const last = messages[messages.length - 1];
  if (kind === 'ollama') last.images = [image];
  else if (kind === 'openai') last.content = [{ type: 'text', text: last.content }, { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${image}` } }];
  else last.content = [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } }, { type: 'text', text: last.content }];
}

async function completeAI(prompt, conversationHistory = [], { system = SYSTEM_PROMPT, signal, image } = {}) {
  const s = loadSettings();
  const id = s.provider;
  const p = PROVIDERS[id];
  const base = String(s[id + 'Url']).replace(/\/+$/, '');
  const model = s[id + 'Model'];
  const key = p.key ? decryptString(s[id + 'KeyEncrypted']) : '';
  if (p.key && !key) throw new Error(`${p.label} API key is missing. Set it in AI Setup.`);
  const messages = [{ role: 'system', content: system }, ...conversationHistory, { role: 'user', content: prompt }];
  if (image) {
    if (id === 'deepseek') throw new Error('DeepSeek cannot read images. For Buddy pick OpenAI, Anthropic, or a vision model in Ollama (e.g. llava).');
    attachImage(p.kind, messages, image);
  }
  const timeout = AbortSignal.timeout(120000);
  const sig = signal ? AbortSignal.any([signal, timeout]) : timeout;

  if (p.kind === 'ollama') {
    const res = await fetch(`${base}/api/chat`, {
      method: 'POST', signal: sig,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, stream: false })
    });
    if (!res.ok) throw await apiError(res, p.label);
    return (await res.json()).message?.content || '';
  }

  if (p.kind === 'openai') {
    const headers = { 'Content-Type': 'application/json' };
    if (key) headers.Authorization = `Bearer ${key}`;
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST', signal: sig, headers,
      body: JSON.stringify({ model, messages, stream: false })
    });
    if (!res.ok) throw await apiError(res, p.label);
    return (await res.json()).choices?.[0]?.message?.content || '';
  }

  // anthropic
  const res = await fetch(`${base}/messages`, {
    method: 'POST', signal: sig,
    headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model, system, max_tokens: 1024,
      messages: messages.filter(m => m.role !== 'system').map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content }))
    })
  });
  if (!res.ok) throw await apiError(res, p.label);
  const data = await res.json();
  return (data.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
}

function setupAIIPC({ captureScreen } = {}) {
  ipcMain.handle('ai-settings:get', () => getPublicSettings());

  ipcMain.handle('ai-settings:save', (_event, updates = {}) => {
    const s = loadSettings();
    if (PROVIDERS[updates.provider]) s.provider = updates.provider;
    for (const id of Object.keys(PROVIDERS)) {
      for (const field of ['Url', 'Model']) {
        const v = updates[id + field];
        if (typeof v === 'string' && v.trim()) s[id + field] = v.trim();
      }
      const keyValue = updates[id + 'Key'];
      if (PROVIDERS[id].key && typeof keyValue === 'string' && keyValue.trim()) {
        s[id + 'KeyEncrypted'] = encryptString(keyValue.trim());
      }
    }
    writeJson(AI_SETTINGS_FILE, s);
    return getPublicSettings();
  });

  ipcMain.handle('ai-settings:clear-key', (_event, provider) => {
    const s = loadSettings();
    if (PROVIDERS[provider]) s[provider + 'KeyEncrypted'] = '';
    writeJson(AI_SETTINGS_FILE, s);
    return getPublicSettings();
  });

  ipcMain.handle('ai-settings:test', async () => {
    try {
      const reply = await completeAI('Reply with the single word OK.');
      return { ok: true, reply: reply.trim().slice(0, 80) };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle('chat:history-get', (_event, slot) => loadChatHistory(slot));

  ipcMain.handle('chat:history-clear', (_event, slot) => {
    saveChatHistory([], slot);
    return { ok: true };
  });

  // screen: true = Buddy. A fresh screenshot goes along with this one message; history keeps only the text.
  ipcMain.handle('chat:send', async (_event, { prompt, slot, screen } = {}) => {
    if (!prompt || !String(prompt).trim()) return { ok: false, error: 'Empty prompt' };
    const history = loadChatHistory(slot);
    const userMsg = { role: 'user', content: (screen ? '📷 ' : '') + String(prompt), timestamp: Date.now() };
    try {
      const image = screen && captureScreen ? await captureScreen() : null;
      const reply = await completeAI(String(prompt), history.slice(-20).map(h => ({ role: h.role, content: h.content })), { image });
      const updated = [...history, userMsg, { role: 'assistant', content: reply, timestamp: Date.now() }];
      saveChatHistory(updated, slot);
      return { ok: true, reply, history: updated.slice(-50) };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
}

module.exports = { attachImage, setupAIIPC, getPublicSettings, completeAI, PROVIDERS };
