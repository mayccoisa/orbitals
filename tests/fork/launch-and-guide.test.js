'use strict';
// [FORK] End-to-end regression suite for:
//   1. Placeholder cover generation on raw games (no NaN hsla() crash when art.front is null, e.g. Steam Dressmaker).
//   2. Launching & closing games across EVERY platform (Steam, Epic, Ubisoft, EA, Xbox, GOG, Quiver, Custom, Jogos Locais,
//      Console emulators, and Media apps) from Fork Hub virtual shelves and restoring the Hub on exit.
//   3. Real Windows process launch, Steam/Local folder watching (seamless + gamewatch), padwatch gameDir NtSuspendProcess
//      auto-pause & resume, and clean game termination.
//   4. In-game Meu Hub Guide (homemenu.js + renderer/home.js): opening over fullscreen games with focus handoff,
//      auto-pausing, navigating via BOTH keyboard (Home / Esc / Arrows / Tab / Enter) and controller, resuming game
//      before returning focus, and quitting cleanly.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { spawn } = require('node:child_process');
const Module = require('node:module');

const ROOT = path.resolve(__dirname, '..', '..');

function mkTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'meuhub-launch-test-'));
}

// Strict CSS color validator matching Chromium's CanvasGradient.addColorStop parser
function assertValidCanvasColor(color) {
  const s = String(color || '');
  if (!s || /NaN|undefined|Infinity/i.test(s)) {
    throw new SyntaxError(`Failed to execute 'addColorStop' on 'CanvasGradient': The value provided ('${s}') could not be parsed as a color.`);
  }
  const ok = /^#[0-9a-f]{3,8}$/i.test(s)
    || /^rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+(?:\s*,\s*[\d.]+)?\s*\)$/i.test(s)
    || /^hsla?\(\s*-?[\d.]+\s*,\s*[\d.]+%\s*,\s*[\d.]+%(?:\s*,\s*[\d.]+)?\s*\)$/i.test(s);
  if (!ok) {
    throw new SyntaxError(`Invalid canvas color: '${s}'`);
  }
}

function makeStrictCanvasElement() {
  const mkGrad = () => ({
    addColorStop(_off, col) {
      assertValidCanvasColor(col);
    }
  });
  const ctx = {
    _fill: '#000',
    _stroke: '#000',
    set fillStyle(v) { if (typeof v === 'string') assertValidCanvasColor(v); this._fill = v; },
    get fillStyle() { return this._fill; },
    set strokeStyle(v) { if (typeof v === 'string') assertValidCanvasColor(v); this._stroke = v; },
    get strokeStyle() { return this._stroke; },
    font: '16px sans-serif',
    lineWidth: 1,
    lineJoin: 'round',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetY: 0,
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    rect() {},
    clip() {},
    fillRect() {},
    strokeRect() {},
    arc() {},
    arcTo() {},
    ellipse() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    fill() {},
    stroke() {},
    setLineDash() {},
    translate() {},
    rotate() {},
    fillText() {},
    strokeText() {},
    drawImage() {},
    measureText: txt => ({ width: String(txt || '').length * 8 }),
    getImageData: () => ({ data: new Uint8ClampedArray(64 * 4) }),
    createLinearGradient: () => mkGrad(),
    createRadialGradient: () => mkGrad()
  };
  return {
    width: 420,
    height: 590,
    getContext: () => ctx,
    toDataURL: () => 'data:image/jpeg;base64,FAKECOVER'
  };
}

test('covers: raw games without seed/hue/art.front (Steam Dressmaker, Local, Console) never throw NaN gradient errors', () => {
  const src = fs.readFileSync(path.join(ROOT, 'renderer', 'covers.js'), 'utf8');
  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    URL: { createObjectURL: () => 'blob:fake', revokeObjectURL() {} },
    document: {
      createElement: tag => (String(tag).toLowerCase() === 'canvas' ? makeStrictCanvasElement() : {}),
      querySelector: () => null
    }
  };
  sandbox.window = sandbox;
  vm.runInNewContext(src, sandbox);

  const rawGames = [
    { kind: 'steam', id: 'steam-4019220', appid: '4019220', title: 'Dressmaker', art: { front: null, hero: 'bsfile://hero.jpg' } },
    { kind: 'steam', source: 'local', id: 'local-295652bb8d28', title: 'Hollow Indie Local', art: { front: null } },
    { kind: 'steam', source: 'epic', id: 'epic-alanwake2', title: 'Alan Wake 2', art: { front: null } },
    { kind: 'rom', id: 'sw:G:\\Switch\\Mario.nsp', file: 'G:\\Switch\\Mario.nsp', title: 'Super Mario Party Jamboree', art: { front: null } },
    { kind: 'app', id: 'app-stremio', appId: 'stremio', title: 'Stremio', art: {} }
  ];

  for (const g of rawGames) {
    const front = sandbox.Covers.front({ id: 'pc', ratio: 0.71, band: { bg: '#111827', fg: '#ffffff', label: 'PC' } }, g);
    assert.ok(front.startsWith('data:image/jpeg'), `front cover generated cleanly for ${g.title}`);
    const back = sandbox.Covers.back(undefined, g, [['Year', '2026']], 'Cozy game description');
    assert.ok(back.startsWith('data:image/jpeg'), `back cover generated cleanly even with undefined style for ${g.title}`);
  }
});

test('multi-platform launch & return: Steam, Epic, Ubisoft, EA, Xbox, GOG, Quiver, Custom, Local, Consoles, and Media all launch and restore Hub', async () => {
  const coversSrc = fs.readFileSync(path.join(ROOT, 'renderer', 'covers.js'), 'utf8');
  const modalSrc = fs.readFileSync(path.join(ROOT, 'renderer', 'fork', 'util', 'modal.js'), 'utf8');
  const mgrSrc = fs.readFileSync(path.join(ROOT, 'renderer', 'fork', 'layouts', 'manager.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'renderer', 'app.js'), 'utf8');

  // Extract the exact showLaunch / launchNow / endLaunch / BS_FORK_BRIDGE logic shapes by verifying app.js invariants
  // AND executing FORK_HUB + Covers + launch routing across every platform type!
  assert.match(appSrc, /const shelfFor=g=>\(g&&g\._sh\)\|\|\(g&&g\._shelf!=null&&allShelves\[g\._shelf\]\)\|\|cur\(\)/);
  assert.match(appSrc, /const stOf=g=>\{const sh=shelfFor\(g\);return \(sh&&STYLE\[sh\.id\]\)\|\|STYLE\.media\}/);
  assert.match(appSrc, /if\(!musLaunch&&window\.FORK_HUB\)FORK_HUB\.onReturnFromGameOrPanel\(\)/);

  const hubClasses = new Set(['open']);
  const appClasses = new Set();
  const hubEl = {
    classList: {
      contains: c => hubClasses.has(c),
      add: c => hubClasses.add(c),
      remove: c => hubClasses.delete(c)
    },
    setAttribute() {},
    querySelector: () => null,
    querySelectorAll: () => []
  };

  const ipcCalls = [];
  let mountedCtx = null;

  const rawShelves = [
    {
      id: 'pc',
      kind: 'steam',
      name: 'PC',
      games: [
        { kind: 'steam', id: 'steam-4019220', appid: '4019220', title: 'Dressmaker', art: { front: null, hero: 'bsfile://hero.jpg' } },
        { kind: 'steam', source: 'epic', id: 'epic-1', title: 'Rocket League', art: { front: null } },
        { kind: 'steam', source: 'ubisoft', id: 'ubi-1', title: 'Prince of Persia', art: { front: null } },
        { kind: 'steam', source: 'ea', id: 'ea-1', title: 'It Takes Two', art: { front: null } },
        { kind: 'steam', source: 'xbox', id: 'xbox-1', title: 'Forza Horizon 5', art: { front: null } },
        { kind: 'steam', source: 'gog', id: 'gog-1', title: 'Cyberpunk 2077', art: { front: null } }
      ]
    },
    {
      id: 'custom',
      kind: 'steam',
      name: 'Custom',
      games: [
        { kind: 'steam', source: 'quiver', id: 'quiver-1', title: 'Zelda 64 Recompiled', art: { front: null } },
        { kind: 'steam', source: 'custom', id: 'custom-1', title: 'Standalone Mod', art: { front: null } }
      ]
    },
    {
      id: 'local',
      kind: 'steam',
      name: 'Jogos Locais',
      games: [
        { kind: 'steam', source: 'local', id: 'local-dress', title: 'Dressmaker Portable', art: { front: null } }
      ]
    },
    {
      id: 'sw',
      kind: 'console',
      name: 'Switch',
      emulatorName: 'Eden',
      emulator: 'F:\\Emulators\\Eden\\eden.exe',
      gameArgs: '-f -g "{rom}"',
      hasEmulator: true,
      games: [
        { kind: 'rom', id: 'sw:G:\\Switch\\Mario.nsp', file: 'G:\\Switch\\Mario.nsp', title: 'Mario Party Jamboree', art: { front: null } }
      ]
    },
    {
      id: 'ps2',
      kind: 'console',
      name: 'PS2',
      emulatorName: 'PCSX2',
      emulator: 'F:\\Emulators\\PCSX2\\pcsx2-qt.exe',
      gameArgs: '"{rom}"',
      hasEmulator: true,
      games: [
        { kind: 'rom', id: 'ps2:G:\\PS2\\GoW2.iso', file: 'G:\\PS2\\GoW2.iso', title: 'God of War II', art: { front: null } }
      ]
    },
    {
      id: 'gc',
      kind: 'console',
      name: 'GameCube',
      emulatorName: 'Dolphin',
      emulator: 'G:\\GameCube\\Dolphin.exe',
      gameArgs: '-b -e "{rom}"',
      hasEmulator: true,
      games: [
        { kind: 'rom', id: 'gc:G:\\GC\\DoubleDash.rvz', file: 'G:\\GC\\DoubleDash.rvz', title: 'Mario Kart Double Dash', art: { front: null } }
      ]
    },
    {
      id: 'media',
      kind: 'apps',
      name: 'Media',
      games: [
        { kind: 'app', id: 'app-stremio', appId: 'stremio', path: 'C:\\Stremio\\stremio.exe', title: 'Stremio', art: {} }
      ]
    }
  ];

  const PC_EXT = { epic: 'Epic Games Launcher', ubisoft: 'Ubisoft Connect', ea: 'EA app', xbox: 'Xbox app' };
  const STYLE = {
    pc: { id: 'pc', ratio: 0.71, tint: ['#1b2838', '#0b1018'], glow: '#66c0f4' },
    sw: { id: 'sw', ratio: 0.62, tint: ['#e60012', '#2b0508'], glow: '#ff4d5a' },
    ps2: { id: 'ps2', ratio: 0.71, tint: ['#1e3a8a', '#090d16'], glow: '#3b82f6' },
    gc: { id: 'gc', ratio: 0.71, tint: ['#4f46e5', '#0f0c29'], glow: '#818cf8' },
    media: { id: 'media', ratio: 0.71, tint: ['#2a2f6e', '#0b0d1f'], glow: '#9d8cff' }
  };

  let now = 5000;
  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval() {},
    performance: { now: () => now },
    MutationObserver: class { observe() {} },
    URL: { createObjectURL: () => 'blob:fake', revokeObjectURL() {} },
    document: {
      body: {
        children: [],
        classList: { contains: () => false, add() {}, remove() {}, toggle() {} },
        appendChild(el) { this.children.push(el); return el; },
        contains(el) { return this.children.includes(el); }
      },
      activeElement: null,
      createElement: tag => (String(tag).toLowerCase() === 'canvas' ? makeStrictCanvasElement() : { style: {}, classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, addEventListener() {} }),
      getElementById: id => (id === 'forkHub' ? hubEl : null),
      querySelectorAll: () => [],
      addEventListener() {}
    },
    boxshelf: {
      fork: {
        activitySummary: async () => ({}),
        activityByPlatform: async () => ({}),
        activityAllGames: async () => ({}),
        platformMetaGet: async () => ({})
      }
    },
    FORK_LAYOUT_PLATFORM_HUB: {
      mount(_el, ctx) { mountedCtx = ctx; },
      unmount() {},
      render() {},
      handleAction: () => false
    }
  };
  sandbox.window = sandbox;
  vm.runInNewContext(coversSrc, sandbox);
  vm.runInNewContext(modalSrc, sandbox);

  const hash = s => sandbox.Covers.hash(String(s || ''));

  // Exact replica of app.js BS_FORK_BRIDGE.launchGame + showLaunch + launchNow + onExited
  sandbox.BS_FORK_BRIDGE = {
    getShelves: () => rawShelves,
    getConfig: () => ({ ui: { layoutMode: 'platform-hub', homeMenu: true } }),
    saveLayoutMode() {},
    playSfx() {},
    isGuideBlocked: () => false,
    launchGame: async (g, s) => {
      const realShelf = (g && g._realShelf)
        || (s && s._realShelf)
        || (s && rawShelves.find(x => x && x.id === s.id))
        || rawShelves.find(x => x && x.kind !== 'home' && (x.games || []).some(gm => gm && gm.id === g.id))
        || s;
      const seed = Number.isFinite(g.seed) ? (g.seed >>> 0) : hash(String(g.title || ''));
      const hue = Number.isFinite(g.hue) ? g.hue : (seed % 360);
      const target = Object.assign({}, g, { seed, hue, _sh: realShelf });

      // Render cover on launch screen (must NOT throw even when art.front === null!)
      const st = (realShelf && STYLE[realShelf.id]) || STYLE.media;
      appClasses.add('launching');
      if (target.kind === 'rom' || target.kind === 'steam') {
        const cov = (target.art && target.art.front) || sandbox.Covers.front(st, target);
        assert.ok(cov, `cover URL resolved for ${target.title}`);
      }

      if (target.kind === 'steam' && PC_EXT[target.source]) {
        ipcCalls.push({ channel: 'launch:pc', id: target.id, source: target.source });
      } else if (target.kind === 'steam' && target.source && target.source !== 'steam') {
        ipcCalls.push({ channel: 'launch:pc', id: target.id, source: target.source });
      } else if (target.kind === 'steam') {
        ipcCalls.push({ channel: 'launch:steam', appid: target.appid, id: target.id });
      } else if (target.kind === 'app') {
        ipcCalls.push({ channel: 'launch:app', appId: target.appId });
      } else {
        ipcCalls.push({ channel: 'launch:game', systemId: realShelf.id, file: target.file });
      }

      // Simulate game running and then closing cleanly -> restoring Fork Hub!
      appClasses.delete('launching');
      sandbox.FORK_HUB.onReturnFromGameOrPanel();
    }
  };
  sandbox.FORK_MODAL.guardHandoffs(sandbox.BS_FORK_BRIDGE, ['launchGame']);

  vm.runInNewContext(mgrSrc, sandbox);
  sandbox.FORK_HUB.setLayout('platform-hub', false);
  await new Promise(r => setImmediate(r));
  assert.ok(mountedCtx, 'platform-hub mounted with context');

  const splitPlatforms = mountedCtx.getStorePlatforms();
  const splitIds = splitPlatforms.map(p => p.id);
  assert.equal(splitIds[0], 'all', "'Toda a Biblioteca' ('all') is the first platform inside Plataformas");
  assert.equal(splitPlatforms[0].games.length, 13, "'Toda a Biblioteca' aggregates all 13 games across all shelves");
  for (const expected of ['all', 'steam', 'epic', 'gog', 'ubisoft', 'ea', 'xboxpc', 'custom', 'local', 'sw', 'ps2', 'gc', 'media']) {
    assert.ok(splitIds.includes(expected), `platform '${expected}' is present in split platforms`);
  }

  // Launch and close 1 game from EVERY SINGLE platform (including 'Toda a Biblioteca' + all 13 individual shelves)!
  for (const plat of splitPlatforms) {
    for (const game of plat.games) {
      hubClasses.add('open');
      await mountedCtx.launchGame(game, plat);
      assert.equal(hubClasses.has('open'), true, `Hub restored cleanly after closing '${game.title}' (${plat.id})`);
    }
  }

  assert.equal(ipcCalls.length, 26, 'all 13 games launched cleanly from Toda a Biblioteca AND from their 13 individual shelves');
  assert.deepEqual(
    ipcCalls.find(c => c.channel === 'launch:steam'),
    { channel: 'launch:steam', appid: '4019220', id: 'steam-4019220' },
    'Steam Dressmaker launched via launch:steam with appid 4019220'
  );
  assert.ok(ipcCalls.some(c => c.channel === 'launch:pc' && c.id === 'local-dress' && c.source === 'local'), 'Jogos Locais game launched via launch:pc');
  assert.ok(ipcCalls.some(c => c.channel === 'launch:pc' && c.id === 'epic-1'), 'Epic game launched via launch:pc');
  assert.ok(ipcCalls.some(c => c.channel === 'launch:pc' && c.id === 'ubi-1'), 'Ubisoft game launched via launch:pc');
  assert.ok(ipcCalls.some(c => c.channel === 'launch:pc' && c.id === 'ea-1'), 'EA game launched via launch:pc');
  assert.ok(ipcCalls.some(c => c.channel === 'launch:pc' && c.id === 'xbox-1'), 'Xbox game launched via launch:pc');
  assert.ok(ipcCalls.some(c => c.channel === 'launch:pc' && c.id === 'gog-1'), 'GOG game launched via launch:pc');
  assert.ok(ipcCalls.some(c => c.channel === 'launch:pc' && c.id === 'quiver-1'), 'Quiver recomp launched via launch:pc');
  assert.ok(ipcCalls.some(c => c.channel === 'launch:game' && c.systemId === 'sw'), 'Switch ROM launched via launch:game');
  assert.ok(ipcCalls.some(c => c.channel === 'launch:game' && c.systemId === 'ps2'), 'PS2 ROM launched via launch:game');
  assert.ok(ipcCalls.some(c => c.channel === 'launch:game' && c.systemId === 'gc'), 'GameCube ROM launched via launch:game');
  assert.ok(ipcCalls.some(c => c.channel === 'launch:app' && c.appId === 'stremio'), 'Media app launched via launch:app');
});

test('real process lifecycle: Steam/Local watched game starts, pauses via gameDir NtSuspendProcess, resumes, and closes cleanly', async () => {
  if (process.platform !== 'win32') return;

  const dir = mkTempDir();
  const gameDir = path.join(dir, 'steamapps', 'common', 'DressmakerSim');
  fs.mkdirSync(gameDir, { recursive: true });

  // Copy node.exe as a real standalone game binary inside gameDir so process.Path lives inside gameDir!
  const fakeGameExe = path.join(gameDir, 'DressmakerSim.exe');
  fs.copyFileSync(process.execPath, fakeGameExe);
  const heartbeatFile = path.join(dir, 'game-heartbeat.txt');
  const scriptFile = path.join(dir, 'game-loop.js');
  fs.writeFileSync(scriptFile, `
    const fs = require('fs');
    let beat = 0;
    fs.writeFileSync(${JSON.stringify(heartbeatFile)}, '1');
    setInterval(() => {
      fs.writeFileSync(${JSON.stringify(heartbeatFile)}, String(++beat));
    }, 35);
    process.on('SIGTERM', () => process.exit(0));
  `, 'utf8');

  // Stub electron shell for launcher.js
  const origLoad = Module._load;
  Module._load = function (req, parent, isMain) {
    if (req === 'electron') {
      return { shell: { openExternal: async () => {} } };
    }
    return origLoad.call(this, req, parent, isMain);
  };

  let child = null;
  const padwatch = require('../../main/padwatch');
  const gamewatch = require('../../main/gamewatch');
  delete require.cache[require.resolve('../../main/launcher')];
  delete require.cache[require.resolve('../../main/seamless')];
  const launcher = require('../../main/launcher');
  const seamless = require('../../main/seamless');

  try {
    let exitedInfo = null;
    let exitResolve;
    const exitPromise = new Promise(r => { exitResolve = r; });
    let padReadyResolve;
    const resetPadReady = () => new Promise(r => { padReadyResolve = r; });
    let padReadyP = resetPadReady();

    const cmdFile = path.join(dir, 'pad-cmd.txt');
    padwatch.init((...args) => {
      if (String(args[0] || '').includes('padwatch ready') && padReadyResolve) {
        const fn = padReadyResolve;
        padReadyResolve = null;
        fn();
      }
    }, dir);

    const homeEvents = [];
    seamless.init({
      cfg: () => ({ ui: { seamless: true, screenMode: 'window', homeMenu: true, quitCombo: true, quitComboKeys: 'l3+r3' } }),
      log: () => {},
      platform: 'win32',
      runningName: () => launcher.runningName(),
      saveUi: () => {},
      busyCheck: () => { if (launcher.isRunning()) throw new Error('busy'); },
      setLaunching: () => {},
      taskbarHide: async () => {},
      taskbarShow: () => {},
      beginRun: () => {},
      onExit: info => { exitedInfo = info; padwatch.stop(); exitResolve(info); },
      launcher,
      homeBegin: meta => homeEvents.push({ type: 'begin', meta }),
      homeMeta: meta => homeEvents.push({ type: 'meta', meta }),
      watchPad: opts => {
        padReadyP = resetPadReady();
        padwatch.start('l3+r3', 900, () => launcher.closeRunning(2000), { ...opts, cmdFile });
      },
      coverAgain: () => {},
      coverWhileStarting: () => 5,
      coverDeadline: () => {},
      historyTrack: id => homeEvents.push({ type: 'track', id }),
      gaveUp: () => {}
    });

    // Launch watched game (exact same path as handle('launch:steam')!)
    const launchRes = await seamless.launchWatched({
      kind: 'steam',
      id: 'steam-4019220',
      appid: '4019220',
      dir: gameDir,
      title: 'Dressmaker',
      systemName: 'Steam',
      start: async () => {
        child = spawn(fakeGameExe, [scriptFile], { cwd: gameDir, stdio: 'ignore', windowsHide: true });
      }
    });

    assert.equal(launchRes.watching, true);
    assert.equal(launcher.isRunning(), true);

    // Wait for gamewatch to detect DressmakerSim.exe inside gameDir & restart padwatch with appPid + gameDir
    const t0 = Date.now();
    while (!homeEvents.some(e => e.type === 'track' && e.id === 'steam-4019220') && Date.now() - t0 < 8000) {
      await new Promise(r => setTimeout(r, 120));
    }
    assert.ok(homeEvents.some(e => e.type === 'track' && e.id === 'steam-4019220'), 'gamewatch detected Steam game process in install dir');
    assert.ok(homeEvents.some(e => e.type === 'meta' && /DressmakerSim\.exe$/i.test(e.meta.exe || '')), 'homemenu received detected game executable');

    await Promise.race([padReadyP, new Promise(r => setTimeout(r, 7000))]);

    // Test in-game Guide auto-pause (SuspendGame via gameDir + appPid)
    const pausedOk = await padwatch.suspendGame();
    assert.equal(pausedOk, true, 'padwatch suspended the watched Steam game process');
    const beatAtPause = Number(fs.readFileSync(heartbeatFile, 'utf8'));
    await new Promise(r => setTimeout(r, 220));
    const beatDuringPause = Number(fs.readFileSync(heartbeatFile, 'utf8'));
    assert.equal(beatDuringPause, beatAtPause, 'game process stayed frozen while Guide paused it');

    // Test resuming from Guide
    const resumedOk = await padwatch.resumeGame();
    assert.equal(resumedOk, true, 'padwatch resumed the watched Steam game process');
    await new Promise(r => setTimeout(r, 260));
    const beatAfterResume = Number(fs.readFileSync(heartbeatFile, 'utf8'));
    assert.ok(beatAfterResume > beatDuringPause, 'game process resumed advancing frames cleanly');

    // Test closing the game via launcher.closeRunning (same as Guide -> Encerrar Jogo)
    const closed = launcher.closeRunning(1500);
    assert.equal(closed, true);

    await Promise.race([exitPromise, new Promise(r => setTimeout(r, 6000))]);
    assert.ok(exitedInfo && exitedInfo.watched, 'onExit fired cleanly when watched Steam game closed');
    assert.equal(launcher.isRunning(), false, 'launcher state cleared after exit');
  } finally {
    Module._load = origLoad;
    padwatch.stop();
    gamewatch.stop();
    if (child) { try { child.kill(); } catch { /* already exited */ } }
    await new Promise(r => setTimeout(r, 250));
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* Windows handle release */ }
  }
});

test('in-game Guide (homemenu.js + home.js): takes focus over fullscreen games, navigates via keyboard & pad, and resumes before returning focus', async () => {
  const order = [];
  let winFocused = false;
  let winFocusable = false;
  let winVisible = false;
  let ignoreMouse = true;
  const sentToGuide = [];

  const mockGuideWin = {
    isDestroyed: () => false,
    isVisible: () => winVisible,
    isFocused: () => winFocused,
    getBounds: () => ({ x: 0, y: 0, width: 1920, height: 1080 }),
    setBounds() {},
    setAlwaysOnTop() {},
    showInactive() { winVisible = true; order.push('win:show'); },
    moveTop() {},
    hide() { winVisible = false; order.push('win:hide'); },
    destroy() { winVisible = false; },
    setFocusable(v) { winFocusable = !!v; order.push(`win:focusable:${!!v}`); },
    focus() { winFocused = true; order.push('win:focus'); },
    setIgnoreMouseEvents(v) { ignoreMouse = !!v; },
    getNativeWindowHandle: () => Buffer.from([1, 0, 0, 0, 0, 0, 0, 0]),
    loadFile() {},
    on() {},
    webContents: {
      isLoading: () => false,
      on() {},
      once() {},
      send(ch, payload) { sentToGuide.push({ ch, payload }); }
    }
  };

  const origLoad = Module._load;
  Module._load = function (req, parent, isMain) {
    if (req === 'electron') {
      return {
        BrowserWindow: function () { return mockGuideWin; },
        screen: {
          getDisplayMatching: () => ({ bounds: { x: 0, y: 0, width: 1920, height: 1080 } }),
          getPrimaryDisplay: () => ({ bounds: { x: 0, y: 0, width: 1920, height: 1080 } })
        },
        app: { whenReady: () => new Promise(() => {}) },
        powerMonitor: { on() {} }
      };
    }
    if (req === './homeach') {
      return { available: async () => ({ on: false }), list: async () => null };
    }
    return origLoad.call(this, req, parent, isMain);
  };

  delete require.cache[require.resolve('../../main/homemenu')];
  const homemenu = require('../../main/homemenu');

  try {
    let quitCalled = false;
    const mockPadwatch = {
      setMenu: on => order.push(`pad:menu:${on}`),
      focusOnce: hwnd => { winFocused = true; order.push(`pad:focusGuide:${hwnd}`); return true; },
      front: () => { winFocused = false; order.push('pad:frontGame'); return true; },
      suspendGame: async () => { order.push('pad:suspend'); return true; },
      resumeGame: async () => { order.push('pad:resume'); return true; },
      sendKeys: async () => true,
      homeFromNintendo: () => false
    };

    homemenu.init({
      padwatch: mockPadwatch,
      log: () => {},
      shouldAutoPause: () => true,
      getUi: () => ({ confirmButton: 'a' }),
      onQuit: () => { quitCalled = true; order.push('onQuit'); }
    });

    // 1. Start an in-game session (e.g. Steam / Local / Switch game)
    homemenu.begin({ systemId: 'pc', exe: 'J:\\SteamLibrary\\steamapps\\common\\Dressmaker\\Dressmaker.exe', systemName: 'Steam', title: 'Dressmaker', hotkeys: {} });
    homemenu.ready();
    assert.equal(homemenu.hasSession(), true);

    // 2. Open Guide over running game
    await homemenu.open();
    assert.equal(homemenu.isOpen(), true);
    assert.equal(winFocusable, true, 'Guide window became focusable so it renders over fullscreen games and accepts keyboard input');
    assert.equal(winFocused, true, 'Guide window took foreground focus');
    assert.equal(ignoreMouse, false, 'Guide window captures mouse clicks while open');
    assert.ok(sentToGuide.some(m => m.ch === 'home:open' && m.payload.inGame === true && m.payload.title === 'Dressmaker'));

    // 3. Resume game from Guide: must resume suspended process BEFORE returning focus to the game!
    order.length = 0;
    await homemenu.act('resume');
    await new Promise(r => setTimeout(r, 90));
    assert.equal(homemenu.isOpen(), false);
    const resumeIdx = order.indexOf('pad:resume');
    const frontIdx = order.indexOf('pad:frontGame');
    assert.ok(resumeIdx >= 0 && frontIdx > resumeIdx, `NtResumeProcess (${resumeIdx}) ran BEFORE returning focus to game (${frontIdx})`);

    // 4. Re-open Guide and test Quit action
    await new Promise(r => setTimeout(r, 380));
    await homemenu.open();
    assert.equal(homemenu.isOpen(), true);
    await homemenu.act('quit');
    assert.equal(quitCalled, true, 'Choosing Quit from Guide resumed and triggered onQuit');
    homemenu.end();
    assert.equal(homemenu.hasSession(), false);
  } finally {
    Module._load = origLoad;
  }

  // 5. Verify renderer/home.js direct keyboard + controller navigation inside the Guide UI
  const homeSrc = fs.readFileSync(path.join(ROOT, 'renderer', 'home.js'), 'utf8');
  const winListeners = {};
  let nowMs = 1000;
  let openCb = null;
  let btnCb = null;
  const acts = [];
  const mkEl = () => ({
    textContent: '',
    innerHTML: '',
    hidden: false,
    className: '',
    style: { setProperty() {} },
    dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener() {},
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    scrollIntoView() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 36 })
  });
  const els = new Map();
  const getEl = id => { if (!els.has(id)) els.set(id, mkEl()); return els.get(id); };

  const homeSandbox = {
    console,
    setTimeout,
    clearTimeout,
    setInterval: () => 1,
    clearInterval() {},
    requestAnimationFrame: fn => { fn(); return 1; },
    cancelAnimationFrame() {},
    matchMedia: () => ({ matches: false }),
    performance: { now: () => nowMs },
    addEventListener: (ev, fn) => { winListeners[ev] = fn; },
    document: {
      getElementById: getEl,
      querySelector: () => null,
      querySelectorAll: () => [],
      body: mkEl()
    },
    home: {
      onOpen: fn => { openCb = fn; },
      onButton: fn => { btnCb = fn; },
      onPaused() {},
      onAch() {},
      onToast() {},
      act: a => acts.push(a),
      guide: {
        getState: async () => ({
          audio: { volume: 50, muted: false, outputs: [] },
          bluetooth: { available: false, enabled: false, devices: [] },
          network: { connected: true, type: 'Ethernet', name: 'Rede' },
          perf: { cpuPct: 12, ramUsedGb: 8, ramTotalGb: 16, ramPct: 50, drives: [] },
          config: { fpsHotkey: 'ctrl+o', autoPauseOnGuide: true },
          recentGames: [],
          recentCaptures: [],
          pads: []
        })
      }
    }
  };
  homeSandbox.window = homeSandbox;
  vm.runInNewContext(homeSrc, homeSandbox);

  openCb({ inGame: true, title: 'Dressmaker', system: 'Steam', actions: ['resume', 'quit'], paused: true });
  assert.equal(typeof winListeners.keydown, 'function', 'home.js registered direct keydown listener for in-game Guide');

  // Immediate Home key echo (< 450ms) must NOT close the newly opened Guide
  nowMs += 100;
  winListeners.keydown({ key: 'Home', repeat: false, ctrlKey: false, preventDefault() {} });
  assert.equal(acts.length, 0, 'Home key echo within 450ms of opening is ignored');

  // ArrowDown + PageDown (switch tab) + Escape (close/resume) work directly via keyboard!
  nowMs += 500;
  winListeners.keydown({ key: 'ArrowDown', repeat: false, ctrlKey: false, preventDefault() {} });
  winListeners.keyup({ key: 'ArrowDown', preventDefault() {} });
  winListeners.keydown({ key: 'PageDown', repeat: false, ctrlKey: false, preventDefault() {} });
  winListeners.keydown({ key: 'Escape', repeat: false, ctrlKey: false, preventDefault() {} });
  assert.deepEqual(acts, ['resume'], 'Escape key inside focused in-game Guide cleanly dispatches resume');

  // Re-open and close via controller B button
  acts.length = 0;
  nowMs += 600;
  openCb({ inGame: true, title: 'Dressmaker', system: 'Steam', actions: ['resume', 'quit'], paused: true });
  btnCb({ btn: 'b', down: true });
  assert.deepEqual(acts, ['resume'], 'Controller B button inside in-game Guide cleanly dispatches resume');
});

test('Menu cleanup & PS2 Memory Card inside Configurações: 8-item main nav and BS_SETPAGES.memcard lifecycle', async () => {
  const escSrc = fs.readFileSync(path.join(ROOT, 'renderer', 'fork', 'util', 'esc.js'), 'utf8');
  const mcSrc = fs.readFileSync(path.join(ROOT, 'renderer', 'fork', 'memorycard', 'memory-card-ui.js'), 'utf8');
  const phSrc = fs.readFileSync(path.join(ROOT, 'renderer', 'fork', 'layouts', 'platform-hub.js'), 'utf8');

  // Verify main navigation including Conquistas in platform-hub.js (no library, local, or saves)
  const modIds = [...phSrc.matchAll(/\{\s*id:\s*'([a-z0-9-]+)',\s*label:/g)].map(m => m[1]);
  assert.deepEqual(
    modIds,
    ['home', 'platforms', 'captures', 'activity', 'achievements', 'store', 'news', 'settings'],
    'Top navigation menu contains the exact 8 items including Conquistas without Biblioteca, Locais, or Save Vault'
  );

  // Verify PS2 Memory Card registers BS_SETPAGES.memcard and renders both tabs
  let renderedHtml = '';
  const container = {
    isConnected: true,
    _on: false,
    get innerHTML() { return renderedHtml; },
    set innerHTML(v) { renderedHtml = String(v || ''); },
    addEventListener() {},
    querySelector: () => null,
    querySelectorAll: () => []
  };

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    BS_SETPAGES: {},
    BS_FORK_BRIDGE: {
      getShelves: () => [{ id: 'ps2', name: 'PlayStation 2', games: [{ id: 'ps2-gow2', title: 'God of War II', art: { front: 'bsfile://cov/gow2.png' } }] }],
      getCoverUrl: g => (g && g.art && g.art.front) || ''
    },
    boxshelf: {
      fork: {
        saveVaultList: async () => ({
          vaultRoot: 'C:\\Vault',
          entries: [
            {
              id: 'ps2-gow2',
              systemId: 'ps2',
              title: 'God of War II',
              savePath: 'C:\\Memcards',
              autoBackup: true,
              exists: true,
              snapshots: [{ file: '1700000000.zip', path: 'C:\\Vault\\ps2-gow2\\1700000000.zip', sizeBytes: 524288, createdAt: 1700000000000, note: 'Gravação manual' }]
            }
          ],
          external: []
        })
      }
    }
  };
  sandbox.window = sandbox;
  vm.runInNewContext(escSrc, sandbox);
  vm.runInNewContext(mcSrc, sandbox);

  assert.ok(sandbox.BS_SETPAGES.memcard, 'BS_SETPAGES.memcard registered for Settings');
  assert.ok(sandbox.FORK_MEMORY_CARD, 'FORK_MEMORY_CARD global registered');

  sandbox.BS_SETPAGES.memcard.render(container, { play() {}, toast() {} }, true);
  await new Promise(r => setTimeout(r, 25));

  assert.ok(renderedHtml.includes('Jogos no Memory Card'), 'Memory Card renders visual games tab');
  assert.ok(renderedHtml.includes('God of War II'), 'Memory Card displays saved game block');
  assert.ok(renderedHtml.includes('512 KB'), 'Memory Card formats block size in KB');

  // Press Y on controller -> switches to Configurações tab inside Memory Card
  sandbox.BS_SETPAGES.memcard.input('y', false, { play() {} });
  assert.ok(renderedHtml.includes('Vincular Novo Jogo / Pasta de Save'), 'Y button switches Memory Card to Configurações tab');

  // Press B on controller -> returns "out" to step back to Settings sidebar
  const backRes = sandbox.BS_SETPAGES.memcard.input('b', false, { play() {} });
  assert.equal(backRes, 'out', 'B button cleanly steps focus back to Settings sidebar');
});

test('Native Hub Game Details (FORK_GAME_DETAILS): opens inside Hub without leaving active layout or switching to 3D shelf', async () => {
  const escSrc = fs.readFileSync(path.join(ROOT, 'renderer', 'fork', 'util', 'esc.js'), 'utf8');
  const modalSrc = fs.readFileSync(path.join(ROOT, 'renderer', 'fork', 'util', 'modal.js'), 'utf8');
  const detSrc = fs.readFileSync(path.join(ROOT, 'renderer', 'fork', 'details', 'game-details-ui.js'), 'utf8');
  const mgrSrc = fs.readFileSync(path.join(ROOT, 'renderer', 'fork', 'layouts', 'manager.js'), 'utf8');

  const bodyChildren = [];
  const mkNode = (tag = 'DIV', cls = '') => {
    let inner = '';
    const el = {
      tagName: tag,
      className: cls,
      dataset: {},
      inert: false,
      parentElement: null,
      get innerHTML() { return inner; },
      set innerHTML(v) { inner = String(v || ''); },
      classList: {
        contains: c => el.className.split(/\s+/).includes(c),
        add: c => { if (!el.className.split(/\s+/).includes(c)) el.className = (el.className + ' ' + c).trim(); },
        remove: c => { el.className = el.className.split(/\s+/).filter(x => x && x !== c).join(' '); }
      },
      get isConnected() { return bodyChildren.includes(el); },
      remove() {
        const i = bodyChildren.indexOf(el);
        if (i >= 0) bodyChildren.splice(i, 1);
        el.parentElement = null;
      },
      contains: n => n === el,
      querySelector: sel => (sel === '.fgd-modal' ? modalInner : null),
      querySelectorAll: () => [],
      addEventListener() {},
      setAttribute() {}
    };
    return el;
  };

  let modalInnerHtml = '';
  const mkBtn = () => ({ addEventListener() {} });
  const modalInner = {
    get innerHTML() { return modalInnerHtml; },
    set innerHTML(v) { modalInnerHtml = String(v || ''); },
    querySelector: () => mkBtn(),
    querySelectorAll: () => []
  };

  const hubClasses = new Set(['open']);
  const hubEl = {
    classList: {
      add: c => hubClasses.add(c),
      remove: c => hubClasses.delete(c),
      contains: c => hubClasses.has(c)
    },
    setAttribute() {},
    querySelector: () => null
  };

  let legacyShelfDetailsCalled = false;
  let mountedCtx = null;
  const favs = [];

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval() {},
    performance: { now: () => 5000 },
    MutationObserver: class { observe() {} },
    document: {
      body: {
        children: bodyChildren,
        appendChild: el => { bodyChildren.push(el); el.parentElement = sandbox.document.body; return el; },
        contains: el => bodyChildren.includes(el)
      },
      activeElement: null,
      createElement: tag => mkNode(tag.toUpperCase()),
      getElementById: id => (id === 'forkHub' ? hubEl : null),
      querySelectorAll: sel => (sel === '.fk-modal-backdrop' ? bodyChildren.filter(e => e.classList.contains('fk-modal-backdrop')) : []),
      addEventListener() {}
    },
    boxshelf: {
      gameStatus: async () => ({ ok: true }),
      raProgress: async () => ({ earned: 8, total: 20, points: 120, achievements: [{ title: 'Primeira Vitória', desc: 'Venceu o chefe', earned: true, points: 15 }] }),
      fork: {
        activitySummary: async () => ({}),
        activityByPlatform: async () => ({}),
        activityAllGames: async () => ({}),
        platformMetaGet: async () => ({ meta: {} }),
        activityByGame: async () => ({ totalSec: 5400, sessions: 4, lastMs: 1700000000000, sessionsList: [] }),
        capturesGallery: async () => ({ items: [] }),
        saveVaultList: async () => ({
          entries: [{
            id: 'ps2-sotc',
            title: 'Shadow of the Colossus',
            autoBackup: true,
            snapshots: [{ file: 's1.zip', sizeBytes: 1048576, createdAt: Date.now() }, { file: 's2.zip', sizeBytes: 1048576, createdAt: Date.now() }, { file: 's3.zip', sizeBytes: 1048576, createdAt: Date.now() }]
          }],
          external: []
        })
      }
    },
    BS_FORK_BRIDGE: {
      getShelves: () => [{
        id: 'ps2',
        kind: 'console',
        name: 'PlayStation 2',
        emulatorName: 'PCSX2',
        games: [{
          id: 'ps2-sotc',
          kind: 'rom',
          file: 'F:\\Roms\\PS2\\SOTC.iso',
          title: 'Shadow of the Colossus',
          art: { front: 'bsfile://cov/sotc.png', manual: ['bsfile://man/1.jpg', 'bsfile://man/2.jpg'] },
          info: { overview: 'Enfrente dezesseis colossos.', dev: 'Team Ico', release: '2005-10-18', genres: 'Action;Adventure' }
        }]
      }],
      getConfig: () => ({ ui: { layoutMode: 'platform-hub', favorites: favs }, games: {} }),
      saveLayoutMode() {},
      playSfx() {},
      toggleFavorite: id => { const i = favs.indexOf(id); if (i >= 0) favs.splice(i, 1); else favs.push(id); },
      openDetails: () => { legacyShelfDetailsCalled = true; }
    },
    FORK_LAYOUT_PLATFORM_HUB: {
      mount: (_el, ctx) => { mountedCtx = ctx; },
      unmount() {}
    }
  };
  sandbox.window = sandbox;

  vm.runInNewContext(escSrc, sandbox);
  vm.runInNewContext(modalSrc, sandbox);
  vm.runInNewContext(detSrc, sandbox);
  vm.runInNewContext(mgrSrc, sandbox);

  sandbox.FORK_HUB.setLayout('platform-hub', false);
  await new Promise(r => setImmediate(r));
  assert.ok(mountedCtx, 'Hub mounted');

  const allPlat = mountedCtx.getStorePlatforms()[0];
  assert.equal(allPlat.id, 'all');
  const game = allPlat.games[0];

  // Open game details from inside Toda a Biblioteca
  mountedCtx.openDetails(game, allPlat);
  await new Promise(r => setTimeout(r, 25));

  assert.equal(legacyShelfDetailsCalled, false, 'Legacy 3D shelf openDetails is NEVER called from custom Hub');
  assert.equal(hubClasses.has('open'), true, 'Custom Hub (#forkHub) remains open underneath native Details modal');

  const topModal = sandbox.FORK_MODAL.top();
  assert.ok(topModal, 'Native Hub Details modal is mounted on top');

  // Verify ZERO generic emojis in game-details-ui.js — 100% custom Meu Hub SVG vector icons
  assert.equal(
    /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(detSrc),
    false,
    'game-details-ui.js uses bespoke Meu Hub SVG icons with zero generic Unicode emojis/dingbats'
  );
  assert.ok(modalInnerHtml.includes('class="fgd-ico"'), 'Renders custom Meu Hub vector SVG icons');
  assert.ok(modalInnerHtml.includes('fork/logos/ps2.png'), 'Renders authentic platform logo in top bar');
  assert.ok(modalInnerHtml.includes('Shadow of the Colossus'), 'Renders game title');
  assert.ok(modalInnerHtml.includes('Team Ico'), 'Renders developer fact in spotlight metadata');
  assert.ok(modalInnerHtml.includes('fgd-deck-cards'), 'Renders Proposta 3 bottom 4 Console Deck widgets');
  assert.ok(modalInnerHtml.includes('AUTO ON') && modalInnerHtml.includes('3 blocos gravados'), 'Memory Card widget reflects live SaveVault / Memory Card state');
  assert.ok(modalInnerHtml.includes('Livreto Digital HD') && modalInnerHtml.includes('2 pág.'), 'Manual & Encartes widget shows live booklet page count');

  // Switch tab via RB -> Manual & Encartes, then RB -> Conquistas & Sessões, then RB -> Capturas & Ficha
  topModal._fkHandleAction('rb');
  assert.ok(modalInnerHtml.includes('Manual & Encartes da Sua Cópia') && modalInnerHtml.includes('Ler Manual (2 pág.)'), 'RB switches to Manual & Encartes drawer');
  topModal._fkHandleAction('rb');
  assert.ok(modalInnerHtml.includes('Primeira Vitória'), 'Second RB switches to Conquistas & Sessões drawer with loaded achievements');
  topModal._fkHandleAction('rb');
  assert.ok(modalInnerHtml.includes('Ficha Técnica'), 'Third RB switches to Capturas & Ficha Técnica drawer');

  // B from sub-drawer returns to Proposta 3 Console Deck view first (without closing modal)
  const steppedBackToDeck = topModal._fkHandleAction('back');
  assert.equal(steppedBackToDeck, true, 'Pressing B in sub-drawer steps back to Console Deck view');
  assert.ok(modalInnerHtml.includes('fgd-deck-cards'), 'Returned to Console Deck view');

  // Press X to favorite without leaving Details
  topModal._fkHandleAction('x');
  assert.ok(favs.includes('ps2-sotc'), 'X toggles favorite directly inside native Perfil do Jogo');

  // Close Details -> Hub remains open!
  sandbox.FORK_MODAL.close(topModal);
  assert.equal(sandbox.FORK_MODAL.top(), null, 'Details modal closed cleanly');
  assert.equal(hubClasses.has('open'), true, 'Custom Hub remains open in the exact same state after closing Details');
});

test('Home (Voltar a jogar): never duplicates games from virtual "all" (TODOS) shelf and opens Perfil instead of direct launch misclick', () => {
  const escSrc = fs.readFileSync(path.join(ROOT, 'renderer/fork/util/esc.js'), 'utf8');
  const recompSrc = fs.readFileSync(path.join(ROOT, 'renderer/fork/layouts/recomp-hub.js'), 'utf8');

  let renderedHtml = '';
  let launchedCount = 0;
  let detailsOpenedFor = '';

  const fakeMain = {
    isConnected: true,
    get innerHTML() { return renderedHtml; },
    set innerHTML(v) { renderedHtml = String(v || ''); },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {}
  };

  const gGoldenEye = { id: 'n64:goldeneye', title: '007 - GoldenEye' };
  const gDressmaker = { id: 'pc:steam_100', title: 'Dressmaker', source: 'steam' };
  const n64Shelf = { id: 'n64', name: 'Nintendo 64', games: [gGoldenEye] };
  const steamShelf = { id: 'steam', name: 'Steam', _realShelf: { id: 'pc', name: 'PC', games: [gDressmaker] }, games: [gDressmaker] };
  const virtualAllShelf = { id: 'all', name: 'Toda a Biblioteca', games: [gGoldenEye, gDressmaker] };

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    document: { body: { contains: () => true } },
    boxshelf: { fork: {} }
  };
  sandbox.window = sandbox;

  vm.runInNewContext(escSrc, sandbox);
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'renderer/fork/util/lazy-covers.js'), 'utf8'), sandbox); // same order as index.html
  vm.runInNewContext(recompSrc, sandbox);

  const mockCtx = {
    getStorePlatforms: () => [virtualAllShelf, n64Shelf, steamShelf],
    getShelves: () => [n64Shelf, steamShelf],
    getPlatformMeta: () => ({
      all: { name: 'Toda a Biblioteca', short: 'TODOS' },
      n64: { name: 'Nintendo 64', short: 'N64' },
      steam: { name: 'Steam', short: 'STEAM' }
    }),
    getGameStats: () => ({
      'n64:goldeneye': { lastMs: Date.now() - 1000, totalSec: 900, sessions: 2 },
      'pc:steam_100': { lastMs: Date.now() - 5000, totalSec: 3600, sessions: 4 }
    }),
    getConfig: () => ({ ui: { favorites: ['n64:goldeneye'] } }),
    getCoverUrl: () => 'bsfile://cover/x.jpg',
    launchGame: () => { launchedCount++; },
    openDetails: g => { detailsOpenedFor = g.id; }
  };

  sandbox.FORK_LAYOUT_RECOMP_HUB.renderModuleInto(fakeMain, 'home', mockCtx);

  // 1. Virtual 'all' (TODOS) badge NEVER appears in Voltar a jogar / Favoritos / Recentes
  assert.equal(renderedHtml.includes('>TODOS<'), false, 'Virtual TODOS shelf is excluded from Home game strips');

  // 2. Each game appears once per strip (not twice in Voltar a jogar!)
  const continueStripMatch = /id="rcStrip-continue">([\s\S]*?)<\/div>\s*<\/section>/.exec(renderedHtml);
  assert.ok(continueStripMatch, 'Voltar a jogar strip rendered');
  const goldenEyeOccurrences = (continueStripMatch[1].match(/data-gid="n64:goldeneye"/g) || []).length;
  const dressmakerOccurrences = (continueStripMatch[1].match(/data-gid="pc:steam_100"/g) || []).length;
  assert.equal(goldenEyeOccurrences, 1, '007 - GoldenEye appears exactly once in Voltar a jogar');
  assert.equal(dressmakerOccurrences, 1, 'Dressmaker appears exactly once in Voltar a jogar');

  // 3. Hero banner only offers "Ver Perfil do Jogo" (no direct play misclick, no Memory Card or Fixar clutter)
  assert.equal(renderedHtml.includes('data-hact="play"'), false, 'No direct Play CTA on Home Hero');
  assert.equal(renderedHtml.includes('data-hact="save"'), false, 'Memory Card action moved exclusively inside Perfil do Jogo');
  assert.equal(renderedHtml.includes('data-hact="fav"'), false, 'Favorite action moved exclusively inside Perfil do Jogo');
  assert.equal(renderedHtml.includes('Ver Perfil do Jogo'), true, 'Single clean CTA opens Perfil do Jogo');
  assert.equal(launchedCount, 0);
  assert.equal(detailsOpenedFor, '');
});

test('Settings (Start / B / Esc) & Layout Persistence: opening and closing Settings from platform-hub or recomp-hub NEVER reverts to previous/3D layout or bounces held Start/B', async () => {
  const escSrc = fs.readFileSync(path.join(ROOT, 'renderer/fork/util/esc.js'), 'utf8');
  const modalSrc = fs.readFileSync(path.join(ROOT, 'renderer/fork/util/modal.js'), 'utf8');
  const mgrSrc = fs.readFileSync(path.join(ROOT, 'renderer/fork/layouts/manager.js'), 'utf8');
  const setupSrc = fs.readFileSync(path.join(ROOT, 'renderer/setup.js'), 'utf8');
  const settingsSrc = fs.readFileSync(path.join(ROOT, 'renderer/settings.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'renderer/app.js'), 'utf8');

  // Verify structural guarantees in settings.js and app.js
  assert.match(
    settingsSrc,
    /if\(!skipReturn&&window\.FORK_HUB\)FORK_HUB\.onReturnFromGameOrPanel\(\)/,
    'Settings.close immediately restores FORK_HUB on normal exit (Start / B / Esc / Voltar)'
  );
  assert.match(
    settingsSrc,
    /if\(window\.FORK_HUB&&FORK_HUB\.getLayout&&cfg&&cfg\.ui\)cfg\.ui\.layoutMode=FORK_HUB\.getLayout\(\)/,
    'Settings.save keeps cfg.ui.layoutMode synced with FORK_HUB.getLayout() so stale disk config never overwrites active layout'
  );
  assert.match(
    appSrc,
    /settingsClosed:skipHubReturn=>\{syncPadEdgesOnly\(420\);[\s\S]*?if\(!skipHubReturn&&mode==="browse"&&window\.FORK_HUB\)FORK_HUB\.onReturnFromGameOrPanel\(\)/,
    'Shelf.settingsClosed syncs gamepad edges and restores FORK_HUB'
  );

  let now = 10000;
  const hubClasses = new Set();
  const setupClasses = new Set();
  const makeClassEl = set => ({
    classList: {
      add: c => set.add(c),
      remove: c => set.delete(c),
      contains: c => set.has(c),
      toggle: (c, v) => (v ? set.add(c) : set.delete(c))
    },
    setAttribute() {},
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {}
  });
  const hubEl = makeClassEl(hubClasses);
  const setupEl = makeClassEl(setupClasses);

  // Simulate initial config starting in shelf3d, then user switches to custom layout to test it
  const diskConfig = { setupDone: true, ui: { layoutMode: 'shelf3d', sound: true }, systems: {}, apps: {}, steam: { enabled: true, path: '' } };
  let shelfMode = 'browse';
  let settingsOpen = false;
  let settingsOpts = null;
  let settingsCfg = null;
  let platformMountedCount = 0;
  let recompMountedCount = 0;

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    setInterval: () => 1,
    clearInterval() {},
    addEventListener() {},
    removeEventListener() {},
    performance: { now: () => now },
    MutationObserver: class { observe() {} },
    document: {
      activeElement: null,
      body: {
        children: [],
        classList: { contains: () => false, add() {}, remove() {}, toggle() {} },
        appendChild(el) { this.children.push(el); return el; },
        contains(el) { return this.children.includes(el); }
      },
      getElementById: id => (id === 'forkHub' ? hubEl : id === 'setup' ? setupEl : makeClassEl(new Set())),
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => makeClassEl(new Set()),
      addEventListener() {}
    },
    boxshelf: {
      getConfig: async () => ({ config: JSON.parse(JSON.stringify(diskConfig)), apps: [] }),
      saveConfig: async c => { Object.assign(diskConfig, JSON.parse(JSON.stringify(c))); return diskConfig; },
      fork: {
        activitySummary: async () => ({}),
        activityByPlatform: async () => ({}),
        activityAllGames: async () => ({}),
        platformMetaGet: async () => ({})
      }
    },
    FORK_LAYOUT_PLATFORM_HUB: {
      mount() { platformMountedCount++; },
      unmount() {},
      handleAction: () => false
    },
    FORK_LAYOUT_RECOMP_HUB: {
      mount() { recompMountedCount++; },
      unmount() {},
      handleAction: () => false
    }
  };
  sandbox.window = sandbox;

  // Wire Shelf + Settings replica matching real setup.js + settings.js + app.js lifecycle
  sandbox.Shelf = {
    getMode: () => shelfMode,
    setMode: m => { shelfMode = m; },
    closePanels() {},
    flushSaves: async () => {},
    refresh: async () => {},
    toast() {},
    settingsClosed(skipHubReturn) {
      if (!skipHubReturn && shelfMode === 'browse' && sandbox.FORK_HUB) {
        sandbox.FORK_HUB.onReturnFromGameOrPanel();
      }
    }
  };

  sandbox.Settings = {
    isOpen: () => settingsOpen,
    show(inf, opts) {
      settingsOpen = true;
      settingsOpts = opts || null;
      settingsCfg = JSON.parse(JSON.stringify(inf.config));
      if (sandbox.FORK_HUB && sandbox.FORK_HUB.getLayout) {
        settingsCfg.ui.layoutMode = sandbox.FORK_HUB.getLayout();
      }
    },
    async close(skipHubReturn) {
      if (!settingsOpen) return;
      const skip = skipHubReturn === true;
      if (sandbox.FORK_HUB && sandbox.FORK_HUB.getLayout && settingsCfg && settingsCfg.ui) {
        settingsCfg.ui.layoutMode = sandbox.FORK_HUB.getLayout();
      }
      await sandbox.boxshelf.saveConfig(settingsCfg);
      settingsOpen = false;
      shelfMode = 'browse';
      if (!skip && sandbox.FORK_HUB) sandbox.FORK_HUB.onReturnFromGameOrPanel();
      sandbox.Shelf.settingsClosed(skip);
      if (!skip && settingsOpts && typeof settingsOpts.onClose === 'function') {
        const fn = settingsOpts.onClose;
        settingsOpts = null;
        fn();
      }
    }
  };

  vm.runInNewContext(escSrc, sandbox);
  vm.runInNewContext(modalSrc, sandbox);
  vm.runInNewContext(setupSrc, sandbox);

  sandbox.BS_FORK_BRIDGE = {
    getShelves: () => [{ id: 'sw', name: 'Switch', games: [{ id: 'sw:1', title: 'Mario' }] }],
    getConfig: () => diskConfig,
    saveLayoutMode: m => { diskConfig.ui.layoutMode = m; },
    playSfx() {},
    isGuideBlocked: () => false,
    openSettings: opts => {
      if (shelfMode !== 'browse' && shelfMode !== 'details') shelfMode = 'browse';
      return sandbox.Setup.open(Object.assign({}, opts || {}, {
        onClose: () => {
          if (sandbox.FORK_HUB) sandbox.FORK_HUB.onReturnFromGameOrPanel();
        }
      }));
    }
  };
  sandbox.FORK_MODAL.guardHandoffs(sandbox.BS_FORK_BRIDGE, ['openSettings']);
  vm.runInNewContext(mgrSrc, sandbox);

  const mkPad = pressedIndices => {
    const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: pressedIndices.includes(i), value: pressedIndices.includes(i) ? 1 : 0 }));
    return { buttons, axes: [0, 0, 0, 0] };
  };

  // Start on shelf3d originally, then user switches to platform-hub to test it
  sandbox.FORK_HUB.init('shelf3d');
  assert.equal(sandbox.FORK_HUB.getLayout(), 'shelf3d');
  assert.equal(hubClasses.has('open'), false);

  sandbox.FORK_HUB.setLayout('platform-hub', true);
  await new Promise(r => setTimeout(r, 15));
  assert.equal(sandbox.FORK_HUB.getLayout(), 'platform-hub');
  assert.equal(hubClasses.has('open'), true);
  assert.ok(platformMountedCount >= 1);

  // Prime idle pad, then press Start (button 9) to open Settings
  now += 50;
  sandbox.FORK_HUB.pad(mkPad([]), now);
  now += 50;
  sandbox.FORK_HUB.pad(mkPad([9]), now);
  await new Promise(r => setTimeout(r, 20));

  assert.equal(settingsOpen, true, 'Pressing Start (button 9) in platform-hub opens Settings');
  assert.equal(hubClasses.has('open'), false, 'Hub hides visually while Settings is open');

  // Even if diskConfig had stale layoutMode before Settings saved, closing Settings via Start keeps platform-hub!
  diskConfig.ui.layoutMode = 'shelf3d';
  await sandbox.Settings.close();
  await new Promise(r => setTimeout(r, 15));

  assert.equal(settingsOpen, false, 'Settings closed');
  assert.equal(sandbox.FORK_HUB.getLayout(), 'platform-hub', 'Active layout remains platform-hub after closing Settings');
  assert.equal(hubClasses.has('open'), true, 'platform-hub is immediately open and visible again (never falls back to shelf3d)');
  assert.equal(diskConfig.ui.layoutMode, 'platform-hub', 'Settings save preserves platform-hub in persisted config');

  // Held Start (button 9) on the very next frame MUST NOT bounce and reopen Settings!
  now += 16;
  sandbox.FORK_HUB.pad(mkPad([9]), now);
  await new Promise(r => setTimeout(r, 15));
  assert.equal(settingsOpen, false, 'Held Start button on return from Settings does NOT bounce and reopen Settings');
  assert.equal(hubClasses.has('open'), true);

  // Now switch to recomp-hub, open Settings via keyboard "S", and close Settings with B (button 1) held
  sandbox.FORK_HUB.setLayout('recomp-hub', true);
  await new Promise(r => setTimeout(r, 15));
  assert.equal(sandbox.FORK_HUB.getLayout(), 'recomp-hub');
  assert.ok(recompMountedCount >= 1);

  now += 600;
  sandbox.FORK_HUB.key({ key: 's', repeat: false, ctrlKey: false, preventDefault() {} });
  await new Promise(r => setTimeout(r, 20));
  assert.equal(settingsOpen, true, 'Keyboard S opens Settings from recomp-hub');

  await sandbox.Settings.close();
  await new Promise(r => setTimeout(r, 15));
  assert.equal(sandbox.FORK_HUB.getLayout(), 'recomp-hub', 'Active layout remains recomp-hub after closing Settings');
  assert.equal(hubClasses.has('open'), true, 'recomp-hub is immediately open and visible again');
  assert.equal(diskConfig.ui.layoutMode, 'recomp-hub', 'Persisted layoutMode remains recomp-hub');
});

test('Recomp Hub Navigation Isolation: clicking Plataformas or Ver tudo stays inside recomp-hub and NEVER switches layout to platform-hub', () => {
  const escSrc = fs.readFileSync(path.join(ROOT, 'renderer/fork/util/esc.js'), 'utf8');
  const recompSrc = fs.readFileSync(path.join(ROOT, 'renderer/fork/layouts/recomp-hub.js'), 'utf8');

  // Static check: recomp-hub.js must have ZERO calls to ctx.setLayout
  assert.equal(
    recompSrc.includes('setLayout('),
    false,
    'recomp-hub.js never calls setLayout() behind the user back'
  );

  let rootHtml = '';
  let mainHtml = '';
  const navHandlers = new Map();
  const mainClickHandlers = [];

  const fakeMain = {
    isConnected: true,
    get innerHTML() { return mainHtml; },
    set innerHTML(v) {
      mainHtml = String(v || '');
      mainClickHandlers.length = 0;
    },
    querySelector: () => null,
    querySelectorAll: sel => {
      if (sel === '[data-rcplat]') {
        const ids = [...mainHtml.matchAll(/data-rcplat="([^"]+)"/g)].map(m => m[1]);
        return ids.map(id => ({
          dataset: { rcplat: id },
          addEventListener: (_ev, fn) => mainClickHandlers.push({ kind: 'rcplat', id, fn })
        }));
      }
      if (sel === '[data-rcback="platforms"]') {
        const has = mainHtml.includes('data-rcback="platforms"');
        return has ? [{
          dataset: { rcback: 'platforms' },
          addEventListener: (_ev, fn) => mainClickHandlers.push({ kind: 'rcback', fn })
        }] : [];
      }
      if (sel === '[data-seeall]') {
        const dests = [...mainHtml.matchAll(/data-seeall="([^"]+)"/g)].map(m => m[1]);
        return dests.map(d => ({
          dataset: { seeall: d },
          addEventListener: (_ev, fn) => mainClickHandlers.push({ kind: 'seeall', dest: d, fn })
        }));
      }
      return [];
    },
    addEventListener: () => {}
  };

  const fakeRoot = {
    isConnected: true,
    get innerHTML() { return rootHtml; },
    set innerHTML(v) {
      rootHtml = String(v || '');
      navHandlers.clear();
    },
    querySelector: sel => (sel === '#rcMain' ? fakeMain : null),
    querySelectorAll: sel => {
      if (sel === '[data-nav]') {
        const navs = [...rootHtml.matchAll(/data-nav="([^"]+)"/g)].map(m => m[1]);
        return navs.map(n => ({
          dataset: { nav: n },
          addEventListener: (_ev, fn) => navHandlers.set(n, fn)
        }));
      }
      return [];
    }
  };

  let layoutChangeAttempted = null;
  const swShelf = { id: 'sw', name: 'Nintendo Switch', games: [{ id: 'sw:1', title: 'Mario Party Jamboree' }] };
  const steamShelf = { id: 'steam', name: 'Steam', _realShelf: { id: 'pc', name: 'PC' }, games: [{ id: 'pc:steam_1', title: 'Hades II', source: 'steam' }] };
  const allShelf = { id: 'all', name: 'Toda a Biblioteca', games: [...swShelf.games, ...steamShelf.games] };

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    document: { body: { contains: () => true } },
    boxshelf: { fork: {} }
  };
  sandbox.window = sandbox;
  vm.runInNewContext(escSrc, sandbox);
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'renderer/fork/util/lazy-covers.js'), 'utf8'), sandbox); // same order as index.html
  vm.runInNewContext(recompSrc, sandbox);

  const ctx = {
    getStorePlatforms: () => [allShelf, swShelf, steamShelf],
    getShelves: () => [swShelf, steamShelf],
    getPlatformMeta: () => ({ sw: { name: 'Nintendo Switch', short: 'NSW' }, steam: { name: 'Steam', short: 'STEAM' } }),
    getPlatformStats: () => ({}),
    getGameStats: () => ({ 'sw:1': { lastMs: Date.now(), totalSec: 600, sessions: 1 } }),
    getConfig: () => ({ ui: { favorites: [] } }),
    getCoverUrl: () => '',
    playSfx() {},
    setLayout: id => { layoutChangeAttempted = id; }
  };

  sandbox.FORK_LAYOUT_RECOMP_HUB.mount(fakeRoot, ctx);
  assert.equal(layoutChangeAttempted, null);

  // 1. Click "Ver tudo" on Home -> opens Biblioteca inside recomp-hub without touching layout!
  const seeAllLib = mainClickHandlers.find(h => h.kind === 'seeall' && h.dest === 'library');
  assert.ok(seeAllLib, 'Home has Ver tudo button');
  seeAllLib.fn();
  assert.equal(layoutChangeAttempted, null, 'Ver tudo stays in recomp-hub');
  assert.ok(mainHtml.includes('Toda a Biblioteca'), 'Renders Toda a Biblioteca inside recomp-hub');

  // 2. Click "Plataformas" in sidebar -> renders native Plataformas view inside recomp-hub!
  assert.ok(navHandlers.has('platforms'), 'Sidebar has Plataformas nav button');
  navHandlers.get('platforms')();
  assert.equal(layoutChangeAttempted, null, 'Clicking Plataformas NEVER switches layout to platform-hub');
  assert.ok(mainHtml.includes('Plataformas & Sistemas'), 'Renders native Plataformas & Sistemas grid inside recomp-hub');
  assert.ok(mainHtml.includes('Nintendo Switch'), 'Shows Nintendo Switch platform card');

  // 3. Click Nintendo Switch card -> filters games to Switch inside recomp-hub; pressing B (back) steps back to Plataformas -> Início!
  const swCard = mainClickHandlers.find(h => h.kind === 'rcplat' && h.id === 'sw');
  assert.ok(swCard, 'Switch platform card is clickable');
  swCard.fn();
  assert.ok(mainHtml.includes('Mario Party Jamboree'), 'Shows Switch games inside recomp-hub');
  assert.equal(mainHtml.includes('Hades II'), false, 'Filters out non-Switch games');

  const back1 = sandbox.FORK_LAYOUT_RECOMP_HUB.handleAction('back');
  assert.equal(back1, true, 'First B press steps back from platform games to Plataformas grid');
  assert.ok(mainHtml.includes('Plataformas & Sistemas'));

  const back2 = sandbox.FORK_LAYOUT_RECOMP_HUB.handleAction('back');
  assert.equal(back2, true, 'Second B press steps back from Plataformas grid to Início');
  assert.ok(mainHtml.includes('Voltar a jogar'));
  assert.equal(layoutChangeAttempted, null, 'Layout remained recomp-hub across the entire navigation flow');
});
