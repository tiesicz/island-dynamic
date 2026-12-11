// Bridge between the island page and the main process: exposes window.robo.
'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

// name: [channel, (...args) => payload]. Without a payload function the first argument is passed through.
const INVOKE = {
  windowGet: ['island:window-get'], windowSet: ['island:window-set'],
  appSettingsGet: ['app:settings-get'], appSettingsSet: ['app:settings-set'], openUrl: ['app:open-url'],
  systemStats: ['system:stats'], volumeGet: ['volume:get'], volumeSet: ['volume:set'], lyricsGet: ['lyrics:get'],
  mediaGet: ['media:get'], mediaControl: ['media:control', (action, value) => ({ action, value })],
  monitorGet: ['monitor:get'], monitorDecide: ['monitor:decide', (id, decision) => ({ id, decision })],
  monitorDismiss: ['monitor:dismiss'], monitorCopyConfig: ['monitor:copy-config'], monitorCopyCodex: ['monitor:copy-codex'],
  projectChoose: ['project:choose'], projectGet: ['project:get'], projectRescan: ['project:rescan'],
  projectSearch: ['project:search'], projectRead: ['project:read'], projectReveal: ['project:reveal'],
  aiSettingsGet: ['ai-settings:get'], aiSettingsSave: ['ai-settings:save'], aiSettingsClearKey: ['ai-settings:clear-key'], aiSettingsTest: ['ai-settings:test'], aiModels: ['ai-settings:models'],
  chatHistoryGet: ['chat:history-get'], chatHistoryClear: ['chat:history-clear'],
  chatSend: ['chat:send', (prompt, slot, screen = false) => ({ prompt, slot, screen: Boolean(screen) })],
  spotifyConnect: ['spotify:connect'], spotifyGetState: ['spotify:get-state'], spotifyDevices: ['spotify:devices'],
  spotifyTransfer: ['spotify:transfer'], spotifyDisconnect: ['spotify:disconnect'],
  spotifyConfigGet: ['spotify:config-get'], spotifyConfigSet: ['spotify:config-set', clientId => ({ clientId })],
  todayGet: ['today:get'], todayConfig: ['today:config'], todayNote: ['today:note'],
  clipsGet: ['today:clips'], clipCopy: ['today:clip-copy'], clipRemove: ['today:clip-remove'], clipsClear: ['today:clips-clear'],
  shelfClear: ['today:shelf-clear'], shelfPick: ['today:shelf-pick'],
  keysGet: ['keys:get'], keysSet: ['keys:set'], clipboardWatch: ['today:clipboard-watch'],
  connectionsStatus: ['connections:status'], claudeConnect: ['connections:claude-on'], claudeDisconnect: ['connections:claude-off'],
  codexConnect: ['connections:codex-on'], codexDisconnect: ['connections:codex-off'],
  dropInfo: ['drop:info'], dropSet: ['drop:set'],
  shelfAdd: ['today:shelf-add'], shelfRemove: ['today:shelf-remove'], shelfOpen: ['today:shelf-open']
};
const SEND = {
  setHitRect: 'island:hit-rect', setIslandScale: 'island:scale', setIslandStyle: 'island:style',
  focusIsland: 'island:focus', tuckIsland: 'island:tuck', openSettings: 'settings:open'
};
const EVENTS = {
  onPointer: 'island:pointer', onCommand: 'island:command', onVolume: 'volume:state',
  onMediaState: 'media:state', onMonitorState: 'monitor:state', onToday: 'today:changed'
};

const api = {
  pathForFile: file => { try { return webUtils.getPathForFile(file); } catch { return ''; } }
};
for (const [name, [channel, payload]] of Object.entries(INVOKE)) {
  api[name] = (...args) => ipcRenderer.invoke(channel, payload ? payload(...args) : args[0]);
}
for (const [name, channel] of Object.entries(SEND)) {
  api[name] = value => ipcRenderer.send(channel, value);
}
for (const [name, channel] of Object.entries(EVENTS)) {
  api[name] = callback => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.off(channel, listener);
  };
}
contextBridge.exposeInMainWorld('robo', api);
