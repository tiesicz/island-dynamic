# Island Dynamic

A free Dynamic Island for Windows. A small black island sits at the top of your screen with Robo, a little robot, inside. Hover over it to peek, click to open it.

No account, no paywall, no telemetry. AI keys you enter stay encrypted on your PC.

## Features

![Home](docs/screenshots/home.png)

| | |
|---|---|
| ![Music](docs/screenshots/media.png) | ![Today](docs/screenshots/today.png) |
| Music with synced lyrics and cover colour | Today: weather, calendar, note, clipboard, shelf |
| ![Resting island](docs/screenshots/rest.png) | ![Focus](docs/screenshots/focus.png) |
| Resting island | Focus timer |
| ![Settings](docs/screenshots/settings-general.png) | ![Phone drop](docs/screenshots/settings-drop.png) |
| Separate settings window | Phone drop over your own Wi-Fi |
| ![Shortcuts](docs/screenshots/settings-keys.png) | ![Calendar](docs/screenshots/settings-calendar.png) |
| Every shortcut can be changed | Google Calendar, Outlook or iCloud via iCal |
| ![Edit Home](docs/screenshots/home-edit.png) | ![AI setup](docs/screenshots/settings-ai.png) |
| Edit Home: drag, add and remove widgets | AI setup with live model list |

| App | What it does |
|---|---|
| **Home** | Big clock, Robo's eyes, status line (Wi-Fi, battery, date) and up to three live cards: AI agents, now playing, focus timer, weather or next event. Tab bar and volume slider at the bottom. Home only shows; setting things up happens in the Settings window. |
| **Music** | Shows what is playing in any app that uses Windows media controls (Spotify, browsers, …), with cover art, a seek bar, play/pause/skip and synced lyrics ([LRCLIB](https://lrclib.net)). The open island glows in the cover colour. Optional: switch Spotify playback to another device. |
| **Chat** | Chat with an AI of your choice, with 4 separate conversations. **Buddy** sends a screenshot of your screen along with your question ("what is this error?"). |
| **Today** | Clock, weather, next calendar event (iCal link, e.g. Google Calendar), a quick note, clipboard history (memory only) and a file shelf (drop files on the island). |
| **Focus** | Focus timer with presets. The small island counts down, and you get a chime and a notification at the end. |
| **Project** | Pick a folder, search its code, read files with line numbers. |
| **AI Monitor** | Live view of your **Claude Code** sessions (what it is doing, Allow/Deny for permission requests, 5-hour and weekly limit) and of **Codex** turns. |
| **AI Setup** | Ollama or LM Studio (local, free), or OpenAI, Anthropic or DeepSeek with your own key. |

**Settings window** (gear icon, or tray → Settings): General, Island (style, size, resting view, cover colour, Robo colour), Home cards and links, Music & Lyrics, Calendar & Weather, **Phone drop**, **Connections** (one-click Claude Code / Codex setup), AI, **Keyboard shortcuts** (all editable), Features (switch off clipboard, pop-ups, battery warning) and About.

**Make it yours:** click ✎ on Home to drag widgets around, remove them (×) or add new ones (AI agents, now playing, focus, weather, next event, CPU & RAM, day progress; up to 6). Drag the corner grip at the bottom right to resize the island, click the pin to keep it open. Synced lyrics show next to a compact player: click a line to jump there. Effects (moving glow, glowing rim, click ripples) can be switched off in Settings → Island.

**Phone drop:** switch it on in Settings, scan the QR code with your phone (same Wi-Fi) and pick files. They land in `Downloads\Island Drop` and on the shelf. Nothing goes through the internet; the link has a new random key each time and only works while drop is on.

Default shortcuts: **Ctrl+Alt+T** opens or closes the island, **Ctrl+Alt+1…7** open an app, **Ctrl+Alt+H** or right-click tucks the island away.

## Install

**Ready-made exe:** download `Island-Dynamic-<version>-portable.exe` from [Releases](../../releases) and double-click it. Windows SmartScreen will warn because the exe is not signed: click *More info → Run anyway*.

**From source** (Node.js 20+):

```powershell
git clone <this repo>
cd island-dynamic
npm install
npm start
```

Build the exe yourself with `npm run dist`. It ends up in `dist\`.

## Connect Claude Code

**One click:** Settings → **Connections** → Claude Code → **Connect**. This adds the hooks and the status line to `%USERPROFILE%\.claude\settings.json`, keeps everything else in it and saves a backup copy (`settings.json.bak-<time>`) first. **Disconnect** removes only our entries. If you already have your own `statusLine`, it is kept (the limit bar then stays empty).

**By hand:** Settings → Connections → **Claude config**, then merge it into `settings.json` yourself.

Start a new Claude Code session. It shows up as a card. Permission requests appear with **Allow / Deny**. If you don't answer within 55 seconds, Claude Code asks in the terminal as usual.

The config runs two small scripts that the app copies to `%USERPROFILE%\.island-dynamic\tools`:
- `claude-hook.cjs` forwards hook events.
- `claude-statusline.cjs` shows your 5-hour and weekly limit.

They only talk to `127.0.0.1:47824` and use a random token from `%USERPROFILE%\.island-dynamic\hook-token`. If the island is not running, Claude Code works as if no hook were set.

## Connect Codex

Settings → Connections → Codex → **Connect** adds a `notify = [...]` line to `%USERPROFILE%\.codex\config.toml` (backup first). Or copy the line with **Codex line** and add it yourself. Finished Codex turns then show up as "Done" cards.

## Spotify devices (optional)

Song info, controls and lyrics work without this. To switch playback between devices:

1. Create a free app at <https://developer.spotify.com/dashboard>.
2. Set the redirect URI `http://127.0.0.1:8888/callback`.
3. Paste the Client ID into Settings → Music & Lyrics.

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

Island Dynamic ist eine kostenlose „Dynamic Island“ für Windows: Home mit großer Uhr und Live-Karten, Musik mit Songtexten und Cover-Farbe, KI-Chat (auch mit Bildschirmfoto), Heute-Übersicht mit Google Calendar, Fokus-Timer, Projektsuche und ein Live-Monitor für Claude Code und Codex. Alles Einstellbare liegt im eigenen Einstellungsfenster (Zahnrad): Verbindungen mit einem Klick, Dateien vom Handy per QR-Code, frei belegbare Tastenkürzel, Funktionen an/aus.

Starten: Exe aus *Releases* doppelklicken, oder `npm install` und dann `npm start`.

Claude Code verbinden: Einstellungen → Verbindungen → Claude Code → Verbinden (vorher wird eine Sicherungskopie angelegt).
