# Robo Island

A free Dynamic Island for Windows. A small black island sits at the top of your screen with Robo, a little robot, inside. Hover over it to peek, click to open it.

No account, no paywall, no telemetry. AI keys you enter stay encrypted on your PC.

## Features

| App | What it does |
|---|---|
| **Music** | Shows what is playing in any app that uses Windows media controls (Spotify, browsers, …), with cover art, a seek bar, play/pause/skip, a volume slider and synced song lyrics ([LRCLIB](https://lrclib.net)). Optional: switch Spotify playback to another device. |
| **Chat** | Chat with an AI of your choice, with 4 separate conversations. **Buddy** sends a screenshot of your screen along with your question ("what is this error?"). |
| **Today** | Clock, weather, next calendar event (iCal link), a quick note, clipboard history (memory only) and a file shelf (drop files on the island). |
| **Focus** | Focus timer with presets. The small island counts down, and you get a chime and a notification at the end. |
| **Project** | Pick a folder, search its code, read files with line numbers. |
| **AI Monitor** | Live view of your **Claude Code** sessions (what it is doing, Allow/Deny for permission requests, 5-hour and weekly limit) and of **Codex** turns. |
| **AI Setup** | Ollama or LM Studio (local, free), or OpenAI, Anthropic or DeepSeek with your own key. |
| **Settings** | Sound, start with Windows, hide in full-screen apps, screen, size, style, what the resting island shows (eyes, clock or CPU/RAM), Robo's colour, language (English/Deutsch), up to 4 website links on Home. |

Shortcuts: **Ctrl+Alt+T** opens or closes the island, **Ctrl+Alt+1…8** open an app, **Ctrl+Alt+H** or right-click tucks the island away.

## Install

**Ready-made exe:** download `Robo-Island-<version>-portable.exe` from [Releases](../../releases) and double-click it. Windows SmartScreen will warn because the exe is not signed: click *More info → Run anyway*.

**From source** (Node.js 20+):

```powershell
git clone <this repo>
cd robo-island
npm install
npm start
```

Build the exe yourself with `npm run dist`. It ends up in `dist\`.

## Connect Claude Code

1. Open the island → **AI Monitor** → **Copy Claude config**.
2. Paste it into `%USERPROFILE%\.claude\settings.json`. If the file already has `hooks` or `statusLine`, merge the entries.
3. Start a new Claude Code session. It shows up as a card. Permission requests appear with **Allow / Deny**. If you don't answer within 55 seconds, Claude Code asks in the terminal as usual.

The config runs two small scripts that the app copies to `%USERPROFILE%\.robo-island\tools`:
- `claude-hook.cjs` forwards hook events.
- `claude-statusline.cjs` shows your 5-hour and weekly limit.

They only talk to `127.0.0.1:47824` and use a random token from `%USERPROFILE%\.robo-island\hook-token`. If the island is not running, Claude Code works as if no hook were set.

## Connect Codex

AI Monitor → **Copy Codex config**. This copies a `notify = [...]` line. Add it to `%USERPROFILE%\.codex\config.toml`. Finished Codex turns then show up as "Done" cards.

## Spotify devices (optional)

Song info, controls and lyrics work without this. To switch playback between devices:

1. Create a free app at <https://developer.spotify.com/dashboard>.
2. Set the redirect URI `http://127.0.0.1:8888/callback`.
3. Paste the Client ID into Settings → Music & Links.

Switching devices needs Spotify Premium.

## Privacy

- **AI keys** are encrypted with Windows (DPAPI via Electron `safeStorage`). They are never written in plain text.
- **Clipboard history** is kept in memory only and is gone when you quit.
- **Buddy** sends a screenshot only when you click it. The screenshot goes to the AI provider you picked. With Ollama it stays on your PC.
- **Network calls**:
  - your chosen AI provider
  - LRCLIB for lyrics
  - Open-Meteo for weather (only if you set a city)
  - your iCal link
  - the Spotify API (only if you linked it)

## Development

```powershell
npm start          # run
npm test           # unit tests (node --test)
npm run dist       # portable exe in dist\
```

Screenshots of every view, for checking layouts without clicking:

```powershell
$env:ROBO_SHOTS="$PWD\shots"; npm start -- --user-data-dir=.\user-data-test
```

Layout:
- `main.js`: app start, tray, shortcuts.
- `src/main/`: one file per backend; PowerShell helpers handle the Windows media session, volume, clipboard and full-screen detection.
- `island.html` + `src/renderer/shell.js`: the island.
- `src/renderer/views/`: one file per app.

## Licence

MIT, see [LICENSE](LICENSE). The bundled fonts Inter and JetBrains Mono are under the SIL Open Font License (see `assets/fonts`).

This is an independent project. It is not affiliated with Anthropic, OpenAI, Spotify or any other product it connects to.

---

## Kurz auf Deutsch

Robo Island ist eine kostenlose „Dynamic Island“ für Windows: Musik mit Songtexten, KI-Chat (auch mit Bildschirmfoto), Heute-Übersicht, Fokus-Timer, Projektsuche und ein Live-Monitor für Claude Code und Codex. Die Sprache folgt Windows. Umstellen kannst du sie unter Einstellungen → Allgemein → Sprache.

Starten: Exe aus *Releases* doppelklicken, oder `npm install` und dann `npm start`.

Claude Code verbinden: KI-Monitor → „Claude-Config kopieren“, dann in `%USERPROFILE%\.claude\settings.json` einfügen.
