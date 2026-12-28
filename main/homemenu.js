// The in-game Home menu: a transparent overlay window over the running emulator (it never takes focus, so the game
// stays fullscreen and keeps receiving keys). The XInput helper (padwatch) reports the Home trigger and, while the
// menu is open, the controller buttons; this module shows the menu, pauses the game and sends the emulator's own
// hotkeys for the chosen action.
const path = require('path');
const { BrowserWindow, screen } = require('electron');
const homeach = require('./homeach'); // (beta.14) the Achievements item: the running game's list, read-only
const emuHotkeys = require('./fork/emu-hotkeys'); // [FORK] remapeamento de atalhos de emuladores (docs/EMULADOR-ACOES-PLAN.md)

// Default hotkeys of each emulator (a console's settings can override any of them: systems.<id>.hotkeys).
// pause is a toggle in all of these. Leave an action out when the emulator has no such feature or no default key.
const HOTKEYS = {
  dolphin: { pause: 'f10', save: 'shift+f1', load: 'f1', shot: 'f9', slot: 1 },
  pcsx2: { pause: 'space', save: 'f1', load: 'f3', shot: 'f8' },
  ppsspp: { save: 'f2', load: 'f4', shot: 'f12' },
  eden: { pause: 'f4', shot: 'ctrl+p' },
  cemu: { shot: 'f12' }, // no save states; F12 is Cemu's screenshot key
  xenia: {},
  shadps4: {},
  rpcs3: { shot: 'f12' }, // RPCS3: F12 screenshot; no default pause toggle or save-state key
  azahar: { pause: 'f4', save: 'ctrl+c', load: 'ctrl+v', shot: 'ctrl+p' }, // Azahar's defaults (save: oldest slot, load: newest)
  // (beta.7) RetroArch's own default keys (no pause: it pauses itself when the Home menu takes the focus) and DuckStation's;
  // Settings → <console> → Set up for me puts them back if they were changed (main/emusetup.js)
  retroarch: { save: 'f2', load: 'f4', shot: 'f8' },
  duckstation: { pause: 'space', save: 'f2', load: 'f1', shot: 'f10' },
  other: {}
};
function emulatorKind(systemId, exe) {
  const n = path.basename(exe || '').toLowerCase();
  if (/^retroarch/.test(n)) return 'retroarch';
  if (/duckstation/.test(n)) return 'duckstation';
  if (/dolphin/.test(n) || systemId === 'gc' || systemId === 'wii') return 'dolphin';
  if (/pcsx2/.test(n) || systemId === 'ps2') return 'pcsx2';
  if (/ppsspp/.test(n) || systemId === 'psp') return 'ppsspp';
  if (/cemu/.test(n) || systemId === 'wiiu') return 'cemu';
  if (/ryujinx|ryubing/.test(n)) return 'ryujinx'; // [FORK] as teclas dele não são as do Eden
  if (/eden|yuzu|sudachi|citron|suyu|eglantine/.test(n) || systemId === 'sw' || systemId === 'sw2') return 'eden';
  if (/xenia/.test(n) || systemId === 'x360') return 'xenia';
  if (/shadps4/.test(n) || systemId === 'ps4') return 'shadps4';
  if (/rpcs3/.test(n) || systemId === 'ps3') return 'rpcs3';
  if (/azahar|lime3ds|citra/.test(n) || systemId === 'n3ds') return 'azahar';
  return 'other';
}
function hotkeysFor(systemId, exe, overrides) {
  const kind = emulatorKind(systemId, exe);
  return emuHotkeys.resolveFor(kind, overrides); // [FORK] defaults expandidos + overrides do usuário
}

let win = null, padwatch = null, log = () => {}, onQuit = () => {}, onPower = () => {}, onShelf = () => {}, getSound = () => null, getUi = () => ({}), shouldAutoPause = () => true;
let onGuideCorner = () => {}; // [FORK] Guia abriu/fechou (libera/trava arrastar e redimensionar o PiP)
let onClosed = () => {}; // [FORK] Guia fechou (modo dos analógicos do ROG Ally)
let session = null; // { meta, keys, startedAt, open, paused, pauseMethod }
let shelf = null;   // the shelf version of the menu while it's open: { open: true }
let hideT = null;

let getMainWin = () => null;
// the screen Orbitals Game itself is on (a TV set up as the second display), not always the primary one
function displayBounds() { try { const m = getMainWin(); if (m && !m.isDestroyed()) return screen.getDisplayMatching(m.getBounds()).bounds; } catch {} return screen.getPrimaryDisplay().bounds; }
// menu-wide preferences: which face button confirms, and the chosen audio output device
function uiExtras() { let u = {}; try { u = getUi() || {}; } catch {} return { confirmButton: u.confirmButton === 'b' ? 'b' : 'a', audioOut: typeof u.audioOut === 'string' ? u.audioOut : '', reduceMotion: u.reduceMotion === true || u.reduceMotion === 'system' ? u.reduceMotion : false }; } /* (beta.12: the menu follows Orbitals Game's Reduce motion, not the system by itself) */
// Confirm "Match my controller" (auto) and Home pressed on a Switch pad: its A (the right button) confirms, as on the shelf,
// and the prompts show its letters (whatever the setting). The helper reports Nintendo pads by position: their A arrives as 'b'.
function ninExtras() { let u = {}; try { u = getUi() || {}; } catch {}
  if (!(padwatch && typeof padwatch.homeFromNintendo === 'function' && padwatch.homeFromNintendo())) return {};
  return u.confirmButton !== 'a' && u.confirmButton !== 'b' ? { confirmButton: 'b', glyphs: 'nintendo' } : { glyphs: 'nintendo' }; }
function init(opts) { if (opts.getWin) getMainWin = opts.getWin; if (opts.getSound) getSound = opts.getSound; if (opts.getUi) getUi = opts.getUi; if (opts.shouldAutoPause) shouldAutoPause = opts.shouldAutoPause; padwatch = opts.padwatch; log = opts.log || log; onQuit = opts.onQuit || onQuit; onPower = opts.onPower || onPower; onShelf = opts.onShelf || onShelf; onGuideCorner = opts.onGuideCorner || onGuideCorner; onClosed = opts.onClosed || onClosed; /* [FORK] */ hookWake(); }
// (Electron's power events only once the app is ready)
let wakeHooked = false;
function hookWake() { if (wakeHooked) return; wakeHooked = true; try { const { app, powerMonitor } = require('electron'); if (powerMonitor && app && typeof app.whenReady === 'function') app.whenReady().then(() => powerMonitor.on('resume', woke)).catch(() => {}); } catch {} }

function ensureWindow() {
  if (win && !win.isDestroyed()) { try { const b = displayBounds(), c = win.getBounds(); if (b.x !== c.x || b.y !== c.y || b.width !== c.width || b.height !== c.height) win.setBounds(b); } catch {} return win; }
  const b = displayBounds();
  win = new BrowserWindow({ x: b.x, y: b.y, width: b.width, height: b.height, show: false, frame: false, transparent: true, focusable: false, skipTaskbar: true,
    resizable: false, movable: false, hasShadow: false, fullscreenable: false, backgroundColor: '#00000000', title: 'Orbitals Game Home',
    webPreferences: { preload: path.join(__dirname, '..', 'preload-home.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false } });
  try { win.setBounds(b); } catch (e) { log('home menu bounds', e.message); } // [FORK] ao criar, o Windows corta a janela na barra de tarefas
  win.setIgnoreMouseEvents(true);
  win.loadFile(path.join(__dirname, '..', 'renderer', 'home.html'));
  win.on('closed', () => { win = null; });
  // (beta.9) the overlay's own page crashed (it did once, the moment the menu opened on the shelf): the controller then went
  // to a dead window, the shelf waited for a menu that never closed, and the Home button found it "already open". Now the
  // dead window goes, the menu closes the normal way (Resume: the controller back to the shelf or the game, a paused game
  // unpaused), and the next Home press makes a fresh overlay
  win.webContents.on('render-process-gone', (e, d) => {
    if (d && d.reason === 'clean-exit') return;
    log('home menu: its page crashed (' + (d && d.reason) + ' ' + (d && d.exitCode) + '): closing the menu so the controller works again');
    const w = win; win = null; clearTimeout(hideT);
    try { if (w && !w.isDestroyed()) w.destroy(); } catch {}
    if ((session && session.open) || shelf) { try { act('resume'); } catch (err) { log('home menu: resume after the crash failed', err.message); shelf = null; if (session) session.open = false; try { padwatch.setMenu(false); } catch {} } }
  });
  return win;
}
// Over an app (Stremio, Nuvio), the menu takes the focus while it's open: the app stays in front behind it otherwise and
// keeps reading the controller itself, so it went on moving around under the menu. Games don't need it (they're paused).
const overApp = () => !!(session && session.meta && session.meta.systemId === 'media');
// [FORK] Take foreground focus for ALL in-game sessions while the Meu Hub Guide is open:
// 1) drops exclusive-fullscreen games (OpenGL / Vulkan / DX11) out of exclusive mode so the Guide is ALWAYS visible on top;
// 2) delivers keyboard (Arrows / Enter / Esc / Home) and mouse input straight to the Guide without leaking into the game;
// 3) gives focus cleanly back to the running game on Resume (after NtResumeProcess / unpause).
const grabsFocus = () => !!session || !!(shelf && shelf.over); // [FORK] over: por cima de um jogo aberto fora do Orbitals
function takeFocus() {
  if (!grabsFocus() || !win || win.isDestroyed()) return;
  try {
    win.setFocusable(true);
    win.focus();
    const b = win.getNativeWindowHandle();
    padwatch.focusOnce(b.length >= 8 ? b.readBigUInt64LE(0).toString() : String(b.readUInt32LE(0)), !session);
  } catch (e) { log('home menu focus', e.message); }
}
function giveBack() { if (!win || win.isDestroyed()) return; try { win.setFocusable(false); } catch {} if (session && grabsFocus()) padwatch.front(overApp()); } // (the pointer stays where it was)
function showWin() { const w = ensureWindow(); clearTimeout(hideT); w.setAlwaysOnTop(true, 'screen-saver'); if (!w.isVisible()) w.showInactive(); w.moveTop(); }
// (beta.14) while the menu is open it takes the mouse and touch too (it lets them through to the game when closed)
function mouse(on) { try { if (win && !win.isDestroyed()) win.setIgnoreMouseEvents(!on); } catch {} }
function hideWinSoon(ms) { clearTimeout(hideT); hideT = setTimeout(() => { if (win && !win.isDestroyed() && !(session && session.open) && !shelf) { mouse(false); win.hide(); } }, ms); }

// a game started: remember what's running and load the overlay now so it opens instantly later
function begin(meta) {
  if (process.platform === 'linux') return; // (Linux: no controller helper to open it during a game yet; no overlay window)
  // a shelf menu left open (or never closed because its page reloaded) must not capture the game's menu
  if (shelf) { shelf = null; padwatch && padwatch.setMenu(false); mouse(false); if (win && !win.isDestroyed()) win.hide(); } // (beta.14: the menu took the mouse while open; a game started from the phone with it open must get the mouse back)
  session = { meta: meta || {}, kind: emulatorKind(meta.systemId, meta.exe), keys: hotkeysFor(meta.systemId, meta.exe, meta.hotkeys), startedAt: Date.now(), open: false, paused: false, ready: false };
  // until the game's window is up the emulator can't take a pause key (and the loading screen is still in front): a
  // Home press then opens the menu at once and pauses as soon as the game is ready (see ready()). Never later than 15 s.
  const s0 = session, rt = setTimeout(() => { if (session === s0 && !s0.ready) ready(); }, 15000); if (rt.unref) rt.unref();
  try { ensureWindow(); } catch (e) { log('home menu window', e.message); }
}
function setMeta(extra) { if (session) Object.assign(session.meta, extra || {}); }
function end() {
  const hasSusp = !!(padwatch && typeof padwatch.hasSuspended === 'function' && padwatch.hasSuspended());
  if (((session && session.paused && session.pauseMethod === 'suspend') || hasSusp) && padwatch && padwatch.resumeGame) {
    try { padwatch.resumeGame(); } catch {}
  }
  session = null; shelf = null; padwatch && padwatch.setMenu(false); if (win && !win.isDestroyed()) { win.destroy(); win = null; }
}

function actionsFor(k) {
  const a = ['resume'];
  if (k.save) a.push('save');
  if (k.load) a.push('load');
  if (k.slotPrev) a.push('slotPrev'); // [FORK]
  if (k.slotNext) a.push('slotNext'); // [FORK]
  if (k.fastForward) a.push('fastForward'); // [FORK]
  if (k.shot) a.push('shot');
  a.push('power', 'quit');
  return a;
}

let lastOpenAt = 0;
async function open() {
  if (!session || session.open) return;
  if (Date.now() - lastOpenAt < 350) return;
  lastOpenAt = Date.now();
  session.open = true; session.slept = false;
  const k = session.keys, m = session.meta;
  // already paused (e.g. left paused by Sleep): don't toggle it back on
  const s = session;
  // the menu comes up straight away; pausing happens alongside (it used to wait for the pause key first)
  padwatch.setMenu(true); showWin(); mouse(true); s.shownAt = Date.now(); if (overApp()) takeFocus();
  onGuideCorner(true); // [FORK]
  const send = () => win && !win.isDestroyed() && session === s && win.webContents.send('home:open', { inGame: true, title: m.title, system: m.systemName, cover: m.cover, accent: m.accent, glyphs: m.glyphs, layout: m.layout,
    emuKind: s.kind, emuName: emuHotkeys.labelOf(s.kind), // [FORK] emulador ativo
    startedAt: s.startedAt, actions: actionsFor(k), power: ['sleep', 'restart', 'shutdown'], canSave: !!k.save, slot: k.slot || 0, paused: s.paused, sound: getSound() || undefined, ...achOf(s), ...uiExtras(), ...ninExtras() });
  if (win.webContents.isLoading()) win.webContents.once('did-finish-load', send); else send();
  achCheck(s);
  if (!s.ready) { s.pausePending = true; takeFocus(); log('home menu: open', m.title || '', '(game still starting: pauses when its window is up)'); return; }
  await pauseNow(s);
  if (session === s && s.open) { showWin(); takeFocus(); }
}
// (beta.14) Achievements: whether the game has any is asked once per game, the first time the menu opens over it (no work
// while it simply plays); the item joins the open menu when the answer comes (at once, usually: it's read from this PC)
const achOf = s => s && s.ach && s.ach.on ? { ach: true, achLabel: s.ach.label, achSrc: s.ach.src } : {};
function achCheck(s) {
  if (!s || s.ach !== undefined) return; s.ach = null;
  homeach.available(s.meta, s).then(a => {
    if (session !== s) return; s.ach = a && a.on ? a : { on: false };
    if (s.ach.on && s.open && win && !win.isDestroyed() && !win.webContents.isLoading()) win.webContents.send('home:ach', achOf(s));
  }, e => { if (session === s) s.ach = undefined; log('home menu: achievements check failed', e && e.message); });
}
// the list, when the item is chosen (null: none for this game yet)
async function achList(force) {
  const s = session; if (!s || !s.open || !(s.ach && s.ach.on)) return null;
  return homeach.list(s.meta, !!force, s);
}
async function pauseNow(s, force = false) {
  const k = s.keys, m = s.meta;
  if (s.pausing || s.paused) return;
  if (!force && !shouldAutoPause()) return;
  s.pausing = true;
  try {
    let ok = false;
    if (k.pause) {
      ok = await padwatch.sendKeys([k.pause]);
      if (session !== s) return;
      if (ok && !s.open) { await padwatch.sendKeys([k.pause]); log('home menu: closed before the pause landed, unpaused again'); return; }
      if (ok) s.pauseMethod = 'keys';
    }
    // [FORK] NtSuspendProcess only on explicit manual pause (force === true).
    // Auto-suspending PC/Steam games on Guide open (R3) while they still hold exclusive fullscreen/DXGI locks froze Windows/ROG Ally.
    if (!ok && force && padwatch && typeof padwatch.suspendGame === 'function') {
      if (session === s && s.open && !overApp() && grabsFocus()) {
        showWin(); takeFocus();
        await new Promise(r => setTimeout(r, 60));
      }
      if (session !== s || !s.open) return;
      ok = await padwatch.suspendGame();
      if (session !== s) { await padwatch.resumeGame(); return; }
      if (!s.open) {
        if (ok || (typeof padwatch.hasSuspended === 'function' && padwatch.hasSuspended())) {
          await padwatch.resumeGame(); log('home menu: closed before suspend landed, resumed');
        }
        return;
      }
      if (ok) s.pauseMethod = 'suspend';
    }
    s.paused = !!ok;
    if (win && !win.isDestroyed()) win.webContents.send('home:paused', !!ok);
  } finally {
    s.pausing = false;
  }
  if (session === s && s.open && !overApp() && grabsFocus()) { showWin(); takeFocus(); }
  log('home menu: open', m.title || '', s.paused ? `(paused:${s.pauseMethod || 'keys'})` : '(running)', s.open && grabsFocus() && !overApp() ? '(menu took the focus)' : '');
}
async function togglePause() {
  const s = session;
  if (!s || !s.open) return { ok: false, paused: false };
  if (s.paused) {
    if (s.pauseMethod === 'suspend' && padwatch && padwatch.resumeGame) await padwatch.resumeGame();
    else if (s.keys && s.keys.pause) await padwatch.sendKeys([s.keys.pause]);
    s.paused = false; s.pauseMethod = null;
    if (win && !win.isDestroyed()) win.webContents.send('home:paused', false);
    return { ok: true, paused: false };
  }
  await pauseNow(s, true);
  return { ok: !!s.paused, paused: !!s.paused };
}
async function pulseGameForAction(fn) {
  const s = session;
  if (s && s.open && s.paused && s.pauseMethod === 'suspend' && padwatch && padwatch.resumeGame) {
    await padwatch.resumeGame();
    await new Promise(r => setTimeout(r, 90));
    let res;
    try { res = await fn(); } finally {
      await new Promise(r => setTimeout(r, 220));
      if (session === s && s.open && s.paused && padwatch.suspendGame) await padwatch.suspendGame();
    }
    return res;
  }
  return fn();
}
async function temporarilyHide(fn) {
  const w = win && !win.isDestroyed() && win.isVisible() ? win : null;
  if (w) { try { w.setOpacity(0); } catch {} await new Promise(r => setTimeout(r, 140)); }
  try { return await fn(); }
  finally { if (w && !w.isDestroyed()) { try { w.setOpacity(1); } catch {} } }
}
// The PC woke from a Sleep chosen in this menu: the game was left paused for the menu's Resume, so the menu comes back
// over it. Orbitals Game can't read the emulator's pause state: a user who unpaused in the emulator first got a Home that
// didn't pause the game and a Resume that paused it (and every Home / Resume after that stayed the wrong way round).
function woke() {
  const s = session; if (!s || !s.slept) return; s.slept = false; if (s.open || !s.paused) return;
  log('home menu: woke from sleep, menu back over the paused game');
  setTimeout(() => { if (session === s && !s.open && s.paused) Promise.resolve(open()).catch(e => log('home menu', e && e.message)); }, 1500);
}
// the game's window is up and Orbitals Game has stepped aside: from now on the menu can pause it. A menu opened while it was
// starting is brought back on top of the game (which just came to the front) and the game is paused now.
function ready() {
  const s = session; if (!s || s.ready) return; s.ready = true;
  if (s.open) { showWin(); setTimeout(() => { if (session === s && s.open) showWin(); }, 400); if (s.pausePending) { s.pausePending = false; pauseNow(s); } }
}
// keep the menu above Orbitals Game's own loading screen while that screen is re-asserting itself on top
function raise() { if (isOpen() && win && !win.isDestroyed()) { try { win.moveTop(); } catch {} } }
function button(name, down) {
  if (!(((session && session.open) || shelf) && win && !win.isDestroyed())) return;
  // the Guide tap that opened the menu (or the controller's own echo of it) must not close it straight away
  const since = Date.now() - ((session && session.open && session.shownAt) || (shelf && shelf.shownAt) || 0);
  if (down && (name === 'home' || name === 'start') && since < 450) { log('home menu: ignored', name, 'just after opening (' + since + ' ms)'); return; }
  win.webContents.send('home:button', { btn: name, down });
}
const isOpen = () => !!((session && session.open) || shelf);

// The shelf version: Orbitals Game itself is in front, nothing is paused; the choice goes back to the shelf (or Power).
// [FORK] às vezes o Windows nega o foco na primeira vez, e as teclas ficariam com o jogo por baixo do Guia: pede de novo
function holdFocus(me) {
  takeFocus();
  for (const ms of [450, 1200]) setTimeout(() => { if (shelf === me && win && !win.isDestroyed() && !win.isFocused()) takeFocus(); }, ms).unref();
}
function openShelf(info, over) { // [FORK] over: a janela da frente (número), que recebe o foco de volta
  if (session || shelf) return false;
  shelf = { open: true, shownAt: Date.now(), over }; padwatch.setMenu(true); showWin(); mouse(true); if (over) holdFocus(shelf);
  onGuideCorner(true); // [FORK]
  const send = () => win && win.webContents.send('home:open', Object.assign({ inGame: false, actions: ['shelfhome', 'museum', 'settings', 'power'], power: ['sleep', 'restart', 'shutdown', 'quitapp'] }, uiExtras(), info || {}));
  if (win.webContents.isLoading()) win.webContents.once('did-finish-load', send); else send();
  log('home menu: open on the shelf'); return true;
}

const TOAST = { save: 'Estado salvo', load: 'Estado carregado', slotPrev: 'Slot anterior', slotNext: 'Próximo slot', fastForward: 'Velocidade alternada', shot: 'Captura salva' }; // [FORK]
// [FORK] Guia por cima de um jogo aberto fora do Orbitals: só fechar devolve o foco ao jogo (true); as outras ações seguem como na estante
function backToGame(hwnd, action) {
  try { if (win && !win.isDestroyed()) win.setFocusable(false); } catch (e) { log('home menu focus', e.message); }
  if (action !== 'resume') return false;
  mouse(false); padwatch.focusOnce(hwnd, true);
  return true;
}
async function act(action) {
  if (shelf && !(session && session.open)) { const over = shelf.over; shelf = null; padwatch.setMenu(false); hideWinSoon(260); log('home menu (shelf):', action); if (!over || !backToGame(over, action)) onShelf(action); onClosed(); onGuideCorner(false); /* [FORK] */ return; }
  setTimeout(() => { if (!isOpen()) mouse(false); }, 180);
  if (!session || !session.open) { mouse(false); return; }
  session.open = false; padwatch.setMenu(false); mouse(false);
  onClosed(); // [FORK]
  onGuideCorner(false);
  try { if (win && !win.isDestroyed()) win.setFocusable(false); } catch {}
  const k = session.keys, keys = [];
  const resumeSuspendedIfNeeded = async () => {
    const hasSusp = !!(padwatch && typeof padwatch.hasSuspended === 'function' && padwatch.hasSuspended());
    if (padwatch && padwatch.resumeGame && ((session && session.paused && session.pauseMethod === 'suspend') || hasSusp)) {
      await padwatch.resumeGame();
      if (session && session.pauseMethod === 'suspend') {
        session.paused = false;
        session.pauseMethod = null;
      }
    }
  };
  if (action === 'quit') { await resumeSuspendedIfNeeded(); log('home menu: quit'); hideWinSoon(250); onQuit(); return; }
  if (action === 'forceQuit') { await resumeSuspendedIfNeeded(); log('home menu: forceQuit'); hideWinSoon(150); onQuit('forceQuit'); return; } // [FORK] rota de escape imediata
  // Restart / Shut down from a game: close it properly first; the power action runs once it has exited
  if (action === 'restart' || action === 'shutdown') { await resumeSuspendedIfNeeded(); log('home menu:', action, '(closing the game first)'); hideWinSoon(250); onQuit(action); return; }
  // Sleep from a game: save a state if the emulator can, leave the game paused (the menu's Resume unpauses after wake)
  if (action === 'sleep') {
    if (k.save) { await resumeSuspendedIfNeeded(); await padwatch.sendKeys([k.save]); }
    hideWinSoon(200); log('home menu: sleep'); if (session) session.slept = true; setTimeout(() => onPower('sleep'), 600); return;
  }
  await resumeSuspendedIfNeeded();
  setTimeout(giveBack, 60); // Return focus AFTER resuming suspended game so its message queue is awake
  if (k[action]) keys.push(k[action]);
  const unpause = session.paused && session.pauseMethod === 'keys' && k.pause;
  if (unpause) { if (keys.length) keys.push('wait150'); keys.push(k.pause); }
  // the screenshot must not catch the menu: let the panel slide away first
  if (action === 'shot') await new Promise(r => setTimeout(r, 380));
  const ok = keys.length ? await padwatch.sendKeys(keys) : true;
  if (ok && unpause && session) { session.paused = false; session.pauseMethod = null; } // only once the unpause key really went through
  const alive_ = win && !win.isDestroyed();
  if (!ok && alive_ && (TOAST[action] || unpause)) { win.webContents.send('home:toast', TOAST[action] ? `Couldn't ${action === 'shot' ? 'take the screenshot' : action === 'save' ? 'save the state' : 'load the state'}` : `Couldn't unpause the game`); hideWinSoon(2600); }
  else if (TOAST[action] && alive_) { win.webContents.send('home:toast', TOAST[action] + (action !== 'shot' && k.slot ? ` · slot ${k.slot}` : '')); hideWinSoon(2300); }
  else hideWinSoon(400);
  log('home menu:', action);
}

function refreshHotkeys() { // [FORK] recarrega atalhos se o usuário remapear com o emulador aberto
  if (!session) return;
  session.keys = hotkeysFor(session.meta.systemId, session.meta.exe, session.meta.hotkeys);
}
const hasSession = () => !!session;
const isWindowFocused = () => !!(win && !win.isDestroyed() && win.isFocused());
function activeEmulatorKind() { return session ? emulatorKind(session.systemId, session.exe) : ''; }
module.exports = { init, begin, setMeta, end, open, ready, raise, openShelf, isOpen, hasSession, isWindowFocused, button, act, woke, achList, togglePause, pulseGameForAction, temporarilyHide, refreshHotkeys, activeEmulatorKind, getSession: () => session, hotkeysFor, emulatorKind, HOTKEYS };
