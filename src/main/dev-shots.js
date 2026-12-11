'use strict';

// Dev aid: ROBO_SHOTS=<dir> [ROBO_SHOTS_VIEWS=a,b] opens each view, saves <view>.png plus log.txt, then quits.
// '@rest' and '@peek' capture the small island (pointer away); 'settings:<page>' captures the Settings window.
// Frames are stepped by hand and read from the canvas, because rAF and capturePage stall while the screen is off.
const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

function runShots(island, dir, views, openSettings) {
  fs.mkdirSync(dir, { recursive: true });
  const log = [];
  const flush = () => fs.writeFileSync(path.join(dir, 'log.txt'), log.join('\n'));
  const page = island.win.webContents;
  page.on('console-message', e => { if (e.level === 'error' || e.level === 'warning') log.push(`${e.level}: ${e.message}`); });
  const at = small => (small ? '{ x: -999, y: 300 }' : '{ x: innerWidth / 2, y: 80 }');
  const step = (n, small) => page.executeJavaScript(`window.__roboDev.step(${n}, ${at(small)})`);
  const snapshot = small => page.executeJavaScript(`(() => {
    window.__roboDev.step(40, ${at(small)});
    const c = document.createElement('canvas');
    c.width = canvas.width; c.height = canvas.height;
    const g = c.getContext('2d');
    g.fillStyle = '#6b7a8f'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(canvas, 0, 0);
    return c.toDataURL('image/png');
  })()`);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  (async () => {
    await wait(2500);
    await step(90);
    for (const view of views) {
      if (view.startsWith('eval:')) { await page.executeJavaScript(fs.readFileSync(view.slice(5), 'utf8')); continue; } // dev: run a JS file to set up state
      if (view.startsWith('settings:')) {
        const win = openSettings(view.slice(9));
        await win.webContents.executeJavaScript(`show(${JSON.stringify(view.slice(9))})`).catch(() => {});
        await wait(1200);
        fs.writeFileSync(path.join(dir, `${view.replace(':', '-')}.png`), (await win.webContents.capturePage()).toPNG());
        log.push(`[state] ${view} ok`);
        flush();
        continue;
      }
      const small = view.startsWith('@');
      if (small) await page.executeJavaScript(`collapse(); ${view === '@peek' ? 'window.__roboPeek(60000);' : ''}`);
      else island.send('island:command', { type: 'view', view });
      await wait(600);
      log.push(`[state] ${await step(60, small)}`);
      const url = await snapshot(small);
      fs.writeFileSync(path.join(dir, `${view.replace('@', '')}.png`), Buffer.from(url.split(',')[1], 'base64'));
      flush();
    }
    app.quit();
  })().catch(err => { log.push('FAILED ' + err.stack); flush(); app.quit(); });
}

module.exports = { runShots };
