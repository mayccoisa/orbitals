'use strict';
// [FORK] Vídeo no canto durante o jogo (docs/YOUTUBE-NO-CANTO-PLAN.md, D1 a D8): a janela pequena que recebe a página
// do web-page.js. Nunca ganha foco, clique nem controle: quem manda nela é o Guia.
const path = require('path');
const { readJson, writeJsonAtomic } = require('./util/fsx');

const CORNERS = ['top-right', 'top-left', 'bottom-left', 'bottom-right'];
const SIZES = { small: 0.19, medium: 0.25, large: 0.34 }; // fração da largura da tela
const DEFAULTS = { corner: 'top-right', size: 'medium', volume: 50 };
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, String(k));

function cleanPrefs(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}, v = Number(r.volume);
  return {
    corner: CORNERS.includes(r.corner) ? r.corner : DEFAULTS.corner,
    size: own(SIZES, r.size) ? r.size : DEFAULTS.size,
    volume: r.volume != null && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : DEFAULTS.volume
  };
}
/** 16:9, com a mesma margem dos dois lados. */
function place(area, { corner, size }) {
  const width = Math.round(area.width * SIZES[size]), height = Math.round(width * 9 / 16), gap = Math.round(area.width * 0.016);
  return {
    x: corner.endsWith('right') ? area.x + area.width - width - gap : area.x + gap,
    y: corner.startsWith('top') ? area.y + gap : area.y + area.height - height - gap,
    width, height
  };
}

function createCorner({ dataDir, log = () => {}, electron = () => require('electron') }) {
  const file = path.join(dataDir, 'web-corner.json');
  let win = null, near = null, prefs = null, saving = Promise.resolve(), saveT = null;

  const load = async () => (prefs = prefs || cleanPrefs(await readJson(file, null)));
  const alive = () => !!(win && !win.isDestroyed());
  function fit() {
    if (!alive()) return;
    const { screen } = electron();
    const d = near && !near.isDestroyed() ? screen.getDisplayMatching(near.getBounds()) : screen.getPrimaryDisplay();
    win.setBounds(place(d.bounds, prefs));
  }
  function raise() {
    if (!alive() || !win.isVisible()) return;
    win.setAlwaysOnTop(true, 'screen-saver');
    win.moveTop();
  }
  return {
    load,
    prefs: () => ({ ...(prefs || DEFAULTS) }),
    /** Cria a janela escondida, no canto escolhido, na tela em que o Orbitals está. */
    async open(main) {
      await load();
      near = main;
      if (!alive()) {
        const { BrowserWindow } = electron();
        win = new BrowserWindow({
          width: 480, height: 270, show: false, frame: false, focusable: false, resizable: false, movable: false, minimizable: false, maximizable: false,
          fullscreenable: false, skipTaskbar: true, backgroundColor: '#000000', webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false }
        });
        win.setIgnoreMouseEvents(true);
        win.setContentProtection(true); // D8: fora das capturas, dos clipes e do print da conquista
      }
      fit();
      return win;
    },
    show(on) {
      if (!alive()) return;
      if (on) { win.showInactive(); raise(); } else win.hide();
    },
    raise,
    async set(patch) {
      prefs = cleanPrefs({ ...await load(), ...patch });
      fit();
      clearTimeout(saveT);
      saveT = setTimeout(() => { saving = saving.then(() => writeJsonAtomic(file, prefs)).catch(e => log('[fork:canto] não gravado:', e.message)); }, 400);
      if (saveT.unref) saveT.unref();
      return { ...prefs };
    },
    close() { if (alive()) win.destroy(); win = null; near = null; }
  };
}

module.exports = { createCorner, cleanPrefs, place, CORNERS, SIZES };
