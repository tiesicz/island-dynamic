// First-start tour: three short pages, shown once (Settings can't reopen it; delete robo:welcomed to see it again).
(function welcomeView() {
  'use strict';

  const PAGES = {
    en: [
      ['Hi, I am Robo!', 'I live at the top of your screen. Hover me to peek, click me to open.', 'Ctrl+Alt+T opens and closes me from anywhere.'],
      ['Everything in one place', 'Music with lyrics, AI chat, today, focus timer, project search and an AI monitor.', 'Ctrl+Alt+1 to 8 jump straight to an app.'],
      ['Free and local', 'No account, no paywall. Your keys stay encrypted on this PC.', 'Right-click me to tuck me away. Ctrl+Alt+H brings me back.']
    ],
    de: [
      ['Hi, ich bin Robo!', 'Ich wohne oben an deinem Bildschirm. Fahr über mich zum Spähen, klick zum Öffnen.', 'Strg+Alt+T öffnet und schließt mich von überall.'],
      ['Alles an einem Ort', 'Musik mit Songtexten, KI-Chat, Heute, Fokus-Timer, Projektsuche und KI-Monitor.', 'Strg+Alt+1 bis 8 springt direkt zu einer App.'],
      ['Kostenlos und lokal', 'Kein Konto, keine Paywall. Deine Keys bleiben verschlüsselt auf diesem PC.', 'Rechtsklick versteckt mich. Strg+Alt+H holt mich zurück.']
    ]
  };
  let page = 0;

  function draw(content) {
    const { x, y, width, height } = content;
    const pages = PAGES[window.__roboLang()] || PAGES.en;
    const [title, body, tip] = pages[page];
    text(title, x + width / 2, y + 34, 20, '#fff', 700, 'center');
    text(body, x + width / 2, y + 66, 12, ui.C.text, 500, 'center', width - 40);
    text(tip, x + width / 2, y + 92, 11, ui.C.accent, 600, 'center', width - 40);
    pages.forEach((_, i) => box(x + width / 2 - 24 + i * 18, y + 112, 10, 4, 2, i === page ? ui.C.accent : '#2a342a'));
    const last = page === pages.length - 1;
    ui.btn({ x: x + width / 2 - 130, y: y + height - 40, width: 120, height: 32 }, 'w-skip', 'Skip');
    ui.btn({ x: x + width / 2 + 10, y: y + height - 40, width: 120, height: 32 }, 'w-next', last ? "Let's go" : 'Next', { primary: true });
  }

  function finish() {
    localStorage.setItem('robo:welcomed', '1');
    window.roboViews.open('home');
  }

  function click(x, y) {
    if (inside(x, y, hit['w-skip'])) { finish(); return true; }
    if (inside(x, y, hit['w-next'])) { if (page < 2) page++; else finish(); return true; }
    return false;
  }

  window.roboViews.register('welcome', { height: 236, draw, click, keydown: e => {
    if (e.key !== 'Enter' || !hit['w-next']) return false;
    click(hit['w-next'].x + 1, hit['w-next'].y + 1);
    return true;
  } });

  if (!localStorage.getItem('robo:welcomed')) {
    const wait = setInterval(() => {
      if (!window.roboViews.ready()) return;
      clearInterval(wait);
      setTimeout(() => window.roboViews.open('welcome'), 600);
    }, 300);
  }
})();
