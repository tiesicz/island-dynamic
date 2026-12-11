// UI language. English strings are the keys; text() in shell.js looks every drawn string up here.
// shortcut: exact-match only, so strings built at runtime (counts, names) stay English; add patterns if needed.
(function i18n() {
  'use strict';
  const DE = {
    'Effects': 'Effekte', 'Moving glow, glowing rim, click ripples.': 'Bewegtes Leuchten, leuchtender Rand, Klick-Wellen.', 'Stay open (pin)': 'Offen lassen (anheften)', 'Same as the pin button in the island.': 'Wie der Pin-Knopf in der Insel.',
    'Widget': 'Widget', 'CPU & RAM': 'CPU & RAM', 'Day progress': 'Tagesfortschritt', 'of the day': 'des Tages', 'All widgets are on Home.': 'Alle Widgets sind auf Home.', 'Widgets on Home': 'Widgets auf Home', 'Tip: on Home, click ✎ to drag widgets around. Up to 6.': 'Tipp: Auf Home ✎ klicken, dann Widgets verschieben. Bis zu 6.', 'Load models': 'Modelle laden', 'Save & test': 'Speichern & testen', 'Save': 'Speichern', 'Remove key': 'Schlüssel entfernen', 'API key': 'API-Schlüssel', 'Model': 'Modell', 'Server URL': 'Server-URL', 'Provider': 'Anbieter', 'Use': 'Nutzen', 'Paste your API key here': 'API-Schlüssel hier einfügen', 'Clear': 'Leeren', '+ Add': '+ Neu', 'Loading…': 'Lädt…',
    'Home': 'Home', 'Music & Lyrics': 'Musik & Songtexte', 'Calendar & Weather': 'Kalender & Wetter', 'Phone drop': 'Handy-Drop', 'Connections': 'Verbindungen', 'AI': 'KI', 'Keyboard shortcuts': 'Tastenkürzel', 'Features': 'Funktionen', 'About': 'Über', 'Basics': 'Grundlagen', 'Look': 'Aussehen', 'Colour from album art': 'Farbe vom Cover', 'Tints the open island with the cover colour.': 'Färbt die offene Insel in der Cover-Farbe.', 'Cards on Home': 'Karten auf Home', 'AI agents': 'KI-Agenten', 'Now playing': 'Läuft gerade', 'Focus timer': 'Fokus-Timer', 'Weather': 'Wetter', 'Next event': 'Nächster Termin', '24-hour clock': '24-Stunden-Uhr', 'Lyrics': 'Songtexte', 'Synced lyrics': 'Synchrone Songtexte', 'Lyric line in the small island': 'Songzeile in der kleinen Insel', 'Calendar': 'Kalender', 'City': 'Stadt', 'iCal link': 'iCal-Link', 'Receive files': 'Dateien empfangen', 'Coding agents': 'Coding-Agenten', 'Connected': 'Verbunden', 'Not connected': 'Nicht verbunden', 'Connect': 'Verbinden', 'Manual setup': 'Manuell einrichten', 'Copy the config instead': 'Stattdessen Config kopieren', 'Claude config': 'Claude-Config', 'Codex line': 'Codex-Zeile', 'Open AI setup': 'KI-Setup öffnen', 'AI provider and key': 'KI-Anbieter und Schlüssel', 'Shortcuts': 'Tastenkürzel', 'Open / close island': 'Insel öffnen / schließen', 'Tuck away / bring back': 'Wegschieben / zurückholen', 'Not set': 'Nicht belegt', 'Press keys…': 'Tasten drücken…', 'Clipboard history': 'Zwischenablage-Verlauf', 'Volume pop-up': 'Lautstärke-Anzeige', 'Song change pop-up': 'Anzeige bei Songwechsel', 'Focus countdown in the small island': 'Fokus-Countdown in der kleinen Insel', 'Low battery warning': 'Warnung bei schwachem Akku', 'Saved.': 'Gespeichert.', 'Copied.': 'Kopiert.', 'Show on': 'Anzeigen auf', 'in Settings': 'in den Einstellungen', 'Focus, ready': 'Fokus, bereit', 'Focus running': 'Fokus läuft', 'Working': 'Arbeitet', 'Needs you': 'Braucht dich', 'Done': 'Fertig', 'No events': 'Keine Termine', 'Next 24 hours': 'Nächste 24 Stunden', 'Set a city in Settings': 'Stadt in den Einstellungen setzen', 'Click a shortcut, then press the new keys. Escape clears it.': 'Klicke ein Kürzel an und drücke die neuen Tasten. Escape löscht es.', 'A switched-off feature does no background work.': 'Eine ausgeschaltete Funktion arbeitet nicht im Hintergrund.', 'Scan with your phone camera (same Wi-Fi), then pick files.': 'Mit der Handykamera scannen (gleiches WLAN), dann Dateien wählen.',
    'Music': 'Musik', 'Chat': 'Chat', 'Today': 'Heute', 'Focus': 'Fokus', 'Project': 'Projekt',
    'AI Monitor': 'KI-Monitor', 'AI Setup': 'KI-Setup', 'Settings': 'Einstellungen',
    'What can I help with?': 'Wobei kann ich helfen?',
    // Music
    'Nothing playing': 'Nichts läuft', 'Playing': 'Läuft', 'Paused': 'Pausiert', 'Open Spotify': 'Spotify öffnen',
    'Link devices': 'Geräte', 'Devices': 'Geräte', 'Play on…': 'Abspielen auf…', 'Loading…': 'Lädt…', 'Back': 'Zurück',
    'No devices found. Open Spotify on the device first.': 'Keine Geräte. Öffne Spotify erst auf dem Gerät.',
    // Chat
    'Ask Robo anything. Type to start.': 'Frag Robo was du willst. Einfach lostippen.',
    'Message Robo… (Enter to send)': 'Nachricht an Robo… (Enter sendet)', 'Waiting for reply…': 'Warte auf Antwort…',
    'Send': 'Senden', 'Clear': 'Leeren',
    // Today
    'WEATHER': 'WETTER', 'NEXT': 'NÄCHSTER TERMIN', 'NOTE': 'NOTIZ', 'CLIPBOARD': 'ZWISCHENABLAGE', 'FILE TRAY': 'DATEIABLAGE',
    'Click to set your city': 'Klicken, um deine Stadt zu setzen', 'Click to add an iCal link': 'Klicken für einen iCal-Link',
    'Click to write a quick note…': 'Klicken für eine schnelle Notiz…', 'Copy text and it shows here': 'Kopierter Text erscheint hier',
    'Drop files on the island': 'Dateien auf die Insel ziehen', 'Nothing in the next 24h': 'Nichts in den nächsten 24 h',
    // Focus
    'FOCUS': 'FOKUS', 'BREAK': 'PAUSE', 'MINUTES (scroll on the ring to fine-tune)': 'MINUTEN (am Ring scrollen zum Feinjustieren)',
    'Start': 'Start', 'Pause': 'Pause', 'Resume': 'Weiter', 'Reset': 'Zurücksetzen', '5 min break': '5 Min Pause',
    'Pick minutes, then Start.': 'Minuten wählen, dann Start.',
    'The small island shows the countdown. You can close this.': 'Die kleine Insel zeigt den Countdown. Du kannst das schließen.',
    'Done! Take a 5 minute break.': 'Geschafft! Mach 5 Minuten Pause.', 'Break over. Start the next focus round.': 'Pause vorbei. Starte die nächste Runde.',
    // Project
    'Choose folder': 'Ordner wählen', 'Other folder': 'Anderer Ordner', 'Rescan': 'Neu scannen', 'Type to search': 'Tippen zum Suchen',
    'No matches': 'Keine Treffer', 'Select a file': 'Datei auswählen',
    // Monitor
    'Allow': 'Erlauben', 'Deny': 'Ablehnen', 'Copy Claude config': 'Claude-Config kopieren', 'Copy Codex config': 'Codex-Config kopieren',
    '5H LIMIT': '5H-LIMIT',
    // AI setup
    'AI PROVIDER': 'KI-ANBIETER', 'API KEY': 'API-KEY', 'SERVER URL': 'SERVER-URL', 'MODEL': 'MODELL',
    'Click to paste your API key': 'Klicken, um deinen API-Key einzufügen', 'Test connection': 'Verbindung testen',
    'Testing…': 'Teste…', 'Remove key': 'Key entfernen',
    // Settings
    'General': 'Allgemein', 'Island': 'Insel', 'Music & Links': 'Musik & Links', 'Sound effects': 'Sounds',
    'Start with Windows': 'Mit Windows starten', 'Hide in full screen': 'Im Vollbild ausblenden', 'Screen': 'Bildschirm',
    'Screen: one screen found': 'Bildschirm: nur einer gefunden', 'Style': 'Stil', 'Size': 'Größe', 'Resting island': 'Ruhende Insel',
    'Robo colour': 'Robo-Farbe', 'Song lyrics (LRCLIB)': 'Songtexte (LRCLIB)', 'Spotify Client ID': 'Spotify Client-ID',
    'Optional: device switching': 'Optional: Gerätewechsel', 'How?': 'Wie?', 'Disconnect': 'Trennen', 'Links on Home': 'Links auf Home',
    'Language': 'Sprache', 'On': 'An', 'Off': 'Aus', 'Attached': 'Angedockt', 'Floating': 'Schwebend', 'Small': 'Klein',
    'Normal': 'Normal', 'Large': 'Groß', 'Eyes': 'Augen', 'Clock': 'Uhr', 'Show': 'Zeigen',
    // Welcome
    'Hi, I am Robo!': 'Hi, ich bin Robo!', 'Next': 'Weiter', "Let's go": 'Los geht’s', 'Skip': 'Überspringen'
  };
  const lang = () => localStorage.getItem('robo:lang') || (navigator.language.startsWith('de') ? 'de' : 'en');
  window.__roboLang = lang;
  window.__roboT = value => (lang() === 'de' && DE[value]) || value;
})();
