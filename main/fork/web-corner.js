'use strict';
// [FORK] Vídeo no canto durante o jogo (docs/YOUTUBE-NO-CANTO-PLAN.md, D1 a D8): a janela pequena que recebe a página
// do web-page.js. Durante o jogo nunca ganha foco, clique nem controle; enquanto o Guia está aberto, libera uma barra
// fina no topo para arrastar e redimensionar livremente, salvando posição e tamanho por app.
const path = require('path');
const { readJson, writeJsonAtomic } = require('./util/fsx');

const CORNERS = ['top-right', 'top-left', 'bottom-left', 'bottom-right'];
const SIZES = { small: 0.19, medium: 0.25, large: 0.34 }; // fração da largura da tela
const DEFAULTS = { corner: 'top-right', size: 'medium', volume: 50 };
const CHROME_TOP = 26;
const MIN_W = 240, MIN_H = 135;
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, String(k));

const CHROME_HTML = '<!doctype html><meta charset="utf-8"><style>'
  + '*{box-sizing:border-box;margin:0;padding:0;user-select:none}'
  + 'html,body{width:100%;height:100%;overflow:hidden;background:#0d0e11;font-family:system-ui,-apple-system,sans-serif}'
  + '.bar{height:26px;display:flex;align-items:center;justify-content:center;gap:8px;padding:0 10px;'
  + 'background:#161922;border-bottom:1px solid rgba(255,255,255,.12);color:rgba(255,255,255,.78);'
  + 'font-size:11px;font-weight:500;letter-spacing:.02em;-webkit-app-region:drag;cursor:move}'
  + '.pill{width:28px;height:4px;border-radius:99px;background:rgba(255,255,255,.35)}'
  + '</style><div class="bar"><span class="pill"></span><span>Arrastar · redimensionar pela borda</span></div>';

function cleanBounds(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const x = Math.round(Number(raw.x)), y = Math.round(Number(raw.y));
  const width = Math.round(Number(raw.width)), height = Math.round(Number(raw.height));
  if (![x, y, width, height].every(Number.isFinite)) return null;
  if (width < MIN_W || height < MIN_H) return null;
  return { x, y, width, height };
}

function clampBounds(rect, area) {
  const maxW = Math.max(MIN_W, Math.round(area.width * 0.85));
  const maxH = Math.max(MIN_H, Math.round(area.height * 0.85));
  const width = Math.max(MIN_W, Math.min(maxW, Math.round(rect.width)));
  const height = Math.max(MIN_H, Math.min(maxH, Math.round(rect.height)));
  const x = Math.max(area.x, Math.min(area.x + area.width - width, Math.round(rect.x)));
  const y = Math.max(area.y, Math.min(area.y + area.height - height, Math.round(rect.y)));
  return { x, y, width, height };
}

function cleanByApp(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw)) {
    const id = String(k || '').trim().slice(0, 24);
    if (!id || !/^[a-z0-9_-]+$/i.test(id) || !v || typeof v !== 'object') continue;
    const entry = {};
    if (CORNERS.includes(v.corner)) entry.corner = v.corner;
    if (own(SIZES, v.size)) entry.size = v.size;
    const custom = cleanBounds(v.custom);
    if (custom) entry.custom = custom;
    if (Object.keys(entry).length) out[id] = entry;
  }
  return out;
}

function cleanPrefs(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}, v = Number(r.volume);
  const base = {
    corner: CORNERS.includes(r.corner) ? r.corner : DEFAULTS.corner,
    size: own(SIZES, r.size) ? r.size : DEFAULTS.size,
    volume: r.volume != null && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : DEFAULTS.volume
  };
  const byApp = cleanByApp(r.byApp);
  if (Object.keys(byApp).length) base.byApp = byApp;
  return base;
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
  let curApp = '', interactive = false, fitting = false;

  const load = async () => (prefs = prefs || cleanPrefs(await readJson(file, null)));
  const alive = () => !!(win && !win.isDestroyed());
  const appSlot = id => (prefs && prefs.byApp && id && own(prefs.byApp, id) ? prefs.byApp[id] : null);
  function effectivePrefs(id = curApp) {
    const base = prefs || DEFAULTS;
    const a = appSlot(id);
    return {
      corner: (a && a.corner) || base.corner,
      size: (a && a.size) || base.size,
      volume: base.volume
    };
  }
  function scheduleSave() {
    clearTimeout(saveT);
    saveT = setTimeout(() => { saving = saving.then(() => writeJsonAtomic(file, prefs)).catch(e => log('[fork:canto] não gravado:', e.message)); }, 400);
    if (saveT.unref) saveT.unref();
  }
  function displayArea() {
    const { screen } = electron();
    const d = near && !near.isDestroyed() ? screen.getDisplayMatching(near.getBounds()) : screen.getPrimaryDisplay();
    return d.bounds;
  }
  function fit(id = curApp) {
    if (!alive()) return;
    const area = displayArea();
    const a = appSlot(id);
    const target = a && a.custom ? clampBounds(a.custom, area) : place(area, effectivePrefs(id));
    fitting = true;
    try { win.setBounds(target); } finally { fitting = false; }
  }
  function onUserBounds() {
    if (!interactive || fitting || !alive() || !prefs) return;
    const raw = typeof win.getBounds === 'function' ? win.getBounds() : null;
    const clean = cleanBounds(raw);
    if (!clean) return;
    const clamped = clampBounds(clean, displayArea());
    if (curApp) {
      prefs.byApp = prefs.byApp || {};
      prefs.byApp[curApp] = { ...(prefs.byApp[curApp] || {}), custom: clamped };
      scheduleSave();
    }
  }
  function raise() {
    if (!alive() || !win.isVisible()) return;
    win.setAlwaysOnTop(true, 'screen-saver');
    win.moveTop();
  }
  function applyInteractive(on) {
    interactive = !!on;
    if (!alive()) return;
    win._orbitalsChromeTop = interactive ? CHROME_TOP : 0;
    win.setIgnoreMouseEvents(!interactive);
    if (typeof win.setMovable === 'function') win.setMovable(interactive);
    if (typeof win.setResizable === 'function') win.setResizable(interactive);
    if (typeof win.emit === 'function') win.emit('resize');
    if (interactive && win.isVisible()) raise();
  }
  return {
    load,
    prefs: (id = curApp) => effectivePrefs(id),
    hasCustom: (id = curApp) => !!(appSlot(id) && appSlot(id).custom),
    /** Cria a janela escondida, no canto escolhido, na tela em que o Orbitals está. */
    async open(main, appId = '') {
      await load();
      near = main;
      curApp = String(appId || '').trim().slice(0, 24);
      if (!alive()) {
        const { BrowserWindow } = electron();
        win = new BrowserWindow({
          width: 480, height: 270, minWidth: MIN_W, minHeight: MIN_H, show: false, frame: false, focusable: false, resizable: false, movable: false, minimizable: false, maximizable: false,
          fullscreenable: false, skipTaskbar: true, backgroundColor: '#000000', webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false }
        });
        win._orbitalsChromeTop = 0;
        win.setIgnoreMouseEvents(true);
        win.setContentProtection(true); // D8: fora das capturas, dos clipes e do print da conquista
        if (typeof win.loadURL === 'function') {
          Promise.resolve(win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(CHROME_HTML))).catch(() => {});
        }
        if (typeof win.on === 'function') {
          win.on('moved', onUserBounds);
          win.on('resized', onUserBounds);
        }
      }
      fit(curApp);
      if (interactive) applyInteractive(true);
      return win;
    },
    show(on) {
      if (!alive()) return;
      if (on) { win.showInactive(); raise(); } else win.hide();
    },
    setInteractive: applyInteractive,
    raise,
    async set(patch = {}, appId = curApp) {
      const cur = await load();
      const id = String(appId || curApp || '').trim().slice(0, 24);
      const next = { ...cur, byApp: { ...(cur.byApp || {}) } };
      if (patch.volume != null) next.volume = patch.volume;
      if (patch.corner != null) next.corner = patch.corner;
      if (patch.size != null) next.size = patch.size;
      if (id) {
        const slot = { ...(next.byApp[id] || {}) };
        if (patch.corner != null) { slot.corner = patch.corner; delete slot.custom; }
        if (patch.size != null) { slot.size = patch.size; delete slot.custom; }
        if (patch.resetPos) delete slot.custom;
        if (patch.custom) slot.custom = patch.custom;
        if (Object.keys(slot).length) next.byApp[id] = slot; else delete next.byApp[id];
      }
      prefs = cleanPrefs(next);
      fit(id);
      scheduleSave();
      return effectivePrefs(id);
    },
    close() { interactive = false; if (alive()) win.destroy(); win = null; near = null; curApp = ''; }
  };
}

module.exports = { createCorner, cleanPrefs, place, clampBounds, CORNERS, SIZES, CHROME_TOP };
