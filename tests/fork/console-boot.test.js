'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const {
  createConsoleBootManager,
  compileShellHostExe,
  SHELL_HOST_CS,
  HIGH_PERF_GUID,
  ULTIMATE_PERF_GUID
} = require(path.join(ROOT, 'main/fork/console-boot.js'));

function mkTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'meuhub-cboot-'));
}

test('console-boot: compiles native Win32 MeuHubShellHost.exe guardian cleanly and passes --self-test', { skip: process.platform !== 'win32' }, () => {
  const dir = mkTempDir();
  try {
    const exe = compileShellHostExe(path.join(dir, 'bin'));
    assert.ok(fs.existsSync(exe), 'MeuHubShellHost.exe compiled');
    const out = execFileSync(exe, ['--self-test'], { encoding: 'utf8' }).trim();
    assert.equal(out, 'SELF_TEST_OK', 'Guardian binary executes and passes self-test');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('console-boot: Winlogon Shell toggle writes target manifest, registers guardian, and restores Explorer on disable', async () => {
  const dir = mkTempDir();
  try {
    let regShell = '';
    const fakeHostExe = path.join(dir, 'bin', 'MeuHubShellHost.exe');
    fs.mkdirSync(path.dirname(fakeHostExe), { recursive: true });
    fs.writeFileSync(fakeHostExe, 'MZ');

    const mgr = createConsoleBootManager({
      dataDir: dir,
      appRoot: ROOT,
      execPath: process.execPath,
      isPackaged: false,
      platform: 'win32',
      compilerAdapter: () => fakeHostExe,
      registryAdapter: {
        getShellValue: () => regShell,
        setShellValue: v => { regShell = v; },
        clearShellValue: () => { regShell = ''; }
      },
      explorerAdapter: {
        isShellRunning: async () => true
      },
      powerAdapter: {
        getActiveScheme: async () => ({ guid: '381b4222-f694-41f0-9685-ff5bb260df2e', name: 'Equilibrado' }),
        listSchemes: async () => [],
        setActiveScheme: async () => true
      }
    });

    const st0 = await mgr.getState();
    assert.equal(st0.config.shellBootEnabled, false);

    // Enable Console Shell Boot
    const st1 = await mgr.setShellBootEnabled(true);
    assert.equal(st1.config.shellBootEnabled, true);
    assert.equal(regShell, `"${fakeHostExe}" shell`, 'HKCU Winlogon Shell points to MeuHubShellHost.exe shell');
    const targetJson = JSON.parse(fs.readFileSync(path.join(dir, 'shell-host-target.json'), 'utf8'));
    assert.equal(targetJson.exe, process.execPath, 'Target manifest stores exact launcher executable');

    // Disable Console Shell Boot
    const st2 = await mgr.setShellBootEnabled(false);
    assert.equal(st2.config.shellBootEnabled, false);
    assert.equal(regShell, '', 'HKCU Winlogon Shell cleared so Explorer boots normally');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('console-boot: portable exe: manifest points to PORTABLE_EXECUTABLE_FILE, not the copy unpacked in TEMP', async () => {
  const dir = mkTempDir();
  try {
    const fakeHostExe = path.join(dir, 'bin', 'MeuHubShellHost.exe');
    fs.mkdirSync(path.dirname(fakeHostExe), { recursive: true });
    fs.writeFileSync(fakeHostExe, 'MZ');
    const realExe = path.join(dir, 'Orbitals', 'MeuHub.exe');
    fs.mkdirSync(path.dirname(realExe), { recursive: true });
    fs.writeFileSync(realExe, 'MZ');
    let regShell = '';
    const mgr = createConsoleBootManager({
      dataDir: dir,
      appRoot: path.dirname(realExe),
      execPath: path.join(os.tmpdir(), '2vRzTmp', 'MeuHub.exe'),
      portableExePath: realExe,
      isPackaged: true,
      platform: 'win32',
      compilerAdapter: () => fakeHostExe,
      registryAdapter: { getShellValue: () => regShell, setShellValue: v => { regShell = v; }, clearShellValue: () => { regShell = ''; } },
      explorerAdapter: { isShellRunning: async () => true },
      powerAdapter: { getActiveScheme: async () => ({ guid: '381b4222-f694-41f0-9685-ff5bb260df2e', name: 'Equilibrado' }), listSchemes: async () => [], setActiveScheme: async () => true }
    });
    await mgr.setShellBootEnabled(true);
    const targetJson = JSON.parse(fs.readFileSync(path.join(dir, 'shell-host-target.json'), 'utf8'));
    assert.equal(targetJson.exe, realExe);
    assert.equal(targetJson.cwd, path.dirname(realExe));
    assert.equal(targetJson.args, '');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('console-boot: Game Boost applies High/Ultimate power plan, EcoQoS off, services & qBittorrent pause, then restores everything on game exit', async () => {
  const dir = mkTempDir();
  try {
    const BALANCED = '381b4222-f694-41f0-9685-ff5bb260df2e';
    let curPower = BALANCED;
    const boostedPids = [];
    const restoredPids = [];
    const qbtCalls = [];
    let servicesChecked = 0;

    const mgr = createConsoleBootManager({
      dataDir: dir,
      platform: 'win32',
      registryAdapter: { getShellValue: () => '', setShellValue() {}, clearShellValue() {} },
      explorerAdapter: { isShellRunning: async () => true },
      powerAdapter: {
        getActiveScheme: async () => ({ guid: curPower, name: curPower === ULTIMATE_PERF_GUID ? 'Desempenho Máximo' : 'Equilibrado' }),
        listSchemes: async () => [
          { guid: BALANCED, name: 'Equilibrado', active: curPower === BALANCED },
          { guid: HIGH_PERF_GUID, name: 'Alto desempenho', active: curPower === HIGH_PERF_GUID },
          { guid: ULTIMATE_PERF_GUID, name: 'Desempenho Máximo', active: curPower === ULTIMATE_PERF_GUID }
        ],
        setActiveScheme: async guid => { curPower = guid; return true; }
      },
      qosAdapter: {
        boost: async (pid, ecoOff) => { boostedPids.push({ pid, ecoOff }); return 'OK'; },
        restore: async pid => { restoredPids.push(pid); return 'RESTORED'; }
      },
      servicesAdapter: async list => { servicesChecked = list.length; return list.length; },
      qbtPauseAdapter: async endpoint => { qbtCalls.push(endpoint); return true; }
    });

    await mgr.updateConfig({ pauseQbtOnGame: true, gameBoostEnabled: true, highPerfPowerPlan: true, disableEcoQos: true });

    await mgr.onGameStart('pc:steam_1091500');
    await mgr.onGamePid(4242);

    assert.equal(curPower, ULTIMATE_PERF_GUID, 'Switched Windows power plan to Ultimate Performance during gameplay');
    assert.deepEqual(boostedPids, [{ pid: 4242, ecoOff: true }], 'Disabled EcoQoS / Power Throttling on game PID');
    assert.ok(servicesChecked >= 6, 'Checked critical gaming/audio/controller services');
    assert.deepEqual(qbtCalls, ['/api/v2/torrents/pause'], 'Paused qBittorrent while game is running');

    // Game exits -> everything restored cleanly!
    await mgr.onGameEnd();
    assert.equal(curPower, BALANCED, 'Restored user original Balanced power scheme after game exited');
    assert.deepEqual(restoredPids, [4242], 'Restored default QoS on game PID');
    assert.deepEqual(qbtCalls, ['/api/v2/torrents/pause', '/api/v2/torrents/resume'], 'Resumed qBittorrent after game exited');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('console-boot: enterDesktopMode starts Explorer and restores deferred startup apps only when Explorer was not running', async () => {
  const dir = mkTempDir();
  try {
    let shellUp = false;
    let startExplorerCount = 0;
    let restoreAppsCount = 0;

    const mgr = createConsoleBootManager({
      dataDir: dir,
      platform: 'win32',
      argv: ['electron', '.', '--console-shell-boot'],
      registryAdapter: { getShellValue: () => '', setShellValue() {}, clearShellValue() {} },
      explorerAdapter: {
        isShellRunning: async () => shellUp,
        startExplorer: async () => { startExplorerCount++; shellUp = true; },
        runUserStartupApps: async () => { restoreAppsCount++; return 4; }
      },
      powerAdapter: { getActiveScheme: async () => null, listSchemes: async () => [], setActiveScheme: async () => false }
    });

    const r1 = await mgr.enterDesktopMode({});
    assert.equal(r1.explorerStarted, true, 'Started Explorer shell on first jump to Desktop');
    assert.equal(r1.restoredApps, 4, 'Restored deferred Windows startup apps');
    assert.equal(startExplorerCount, 1);
    assert.equal(restoreAppsCount, 1);

    // Second call while Explorer is already running -> idempotent!
    const r2 = await mgr.enterDesktopMode({});
    assert.equal(r2.explorerStarted, false, 'Does not re-launch Explorer when already running');
    assert.equal(restoreAppsCount, 1, 'Does not duplicate user startup apps');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('console-boot UI (BS_SETPAGES.consoleboot): renders inside Configurações, switches tabs via Y, and steps back via B', async () => {
  const escSrc = fs.readFileSync(path.join(ROOT, 'renderer/fork/util/esc.js'), 'utf8');
  const uiSrc = fs.readFileSync(path.join(ROOT, 'renderer/fork/consoleboot/console-boot-ui.js'), 'utf8');

  let html = '';
  const container = {
    get innerHTML() { return html; },
    set innerHTML(v) { html = String(v || ''); },
    querySelectorAll: () => []
  };

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    addEventListener() {},
    document: {
      documentElement: { classList: { add() {}, remove() {} } },
      body: { contains: () => true, classList: { toggle() {} } },
      activeElement: null
    },
    boxshelf: {
      fork: {
        consoleBootState: async () => ({
          config: {
            shellBootEnabled: true,
            restoreStartupAppsOnDesktop: true,
            gameBoostEnabled: true,
            highPerfPowerPlan: true,
            disableEcoQos: true,
            ensureGamingServices: true,
            pauseQbtOnGame: false,
            autoHideCursor: true,
            autoHideCursorMs: 1500,
            customStartupApps: [{ id: 'a1', name: 'Lossless Scaling', path: 'C:\\Tools\\LosslessScaling.exe', startMinimized: true, enabled: true }]
          },
          session: {
            bootedAsConsoleShell: true,
            explorerRunning: false,
            activePowerPlan: 'Desempenho Máximo'
          }
        }),
        onConsoleBootState: () => () => {}
      }
    }
  };
  sandbox.window = sandbox;
  vm.runInNewContext(escSrc, sandbox);
  vm.runInNewContext(uiSrc, sandbox);

  assert.ok(sandbox.BS_SETPAGES.consoleboot, 'BS_SETPAGES.consoleboot registered for Settings');
  sandbox.BS_SETPAGES.consoleboot.render(container, { play() {} }, true);
  await new Promise(r => setTimeout(r, 25));

  assert.ok(html.includes('Direto no Orbitals Game (Modo Console)'), 'Displays active Console Boot status');
  assert.ok(html.includes('Console Puro (Sem Explorer)'), 'Displays pure console session state');
  assert.ok(html.includes('Desativar EcoQoS / Power Throttling'), 'Renders Game Boost rows');

  // Press Y -> switches to Apps do Modo Jogo tab
  sandbox.BS_SETPAGES.consoleboot.input('y', false, { play() {} });
  assert.ok(html.includes('Lossless Scaling'), 'Y button switches to Custom Gaming Startup Apps tab');

  // Press B -> steps back to Settings sidebar
  const out = sandbox.BS_SETPAGES.consoleboot.input('b', false, { play() {} });
  assert.equal(out, 'out', 'B button returns focus to Settings sidebar');
});

test('main.js enforces clean Big Picture fullscreen on --console-shell-boot without startup resize loops', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  assert.ok(mainSrc.includes("const CONSOLE_SHELL_BOOT = process.argv.includes('--console-shell-boot');"), 'detects --console-shell-boot flag');
  assert.ok(mainSrc.includes('const wantFullscreen = !WINDOWED && (CONSOLE_SHELL_BOOT || seamless.startFullscreen(cfg.ui.startFullscreen));'), 'forces fullscreen in console shell boot unless --windowed');
  assert.ok(mainSrc.includes('win.setMenuBarVisibility(false)'), 'hides menu bar in fullscreen mode');
  assert.ok(!mainSrc.includes('enforceBigPictureFullscreen'), 'does not run repeated fullscreen/setBounds timers on startup');
});

test('compileShellHostExe skips recompilation when source matches (UTF-8 BOM safe)', () => {
  if (process.platform !== 'win32') return;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'meuhub-cb-bom-'));
  try {
    const binDir = path.join(tmp, 'bin');
    const exe1 = compileShellHostExe(binDir);
    const mtime1 = fs.statSync(exe1).mtimeMs;
    const exe2 = compileShellHostExe(binDir);
    const mtime2 = fs.statSync(exe2).mtimeMs;
    assert.equal(exe1, exe2);
    assert.equal(mtime1, mtime2, 'second call must not recompile identical MeuHubShellHost.cs');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('console-boot: registry is read off the main process, once, and reused while the screen opens', async () => {
  const dir = mkTempDir();
  try {
    let asyncCalls = 0;
    const mgr = createConsoleBootManager({
      dataDir: dir,
      platform: 'win32',
      registryAdapter: {
        getShellValue: () => { throw new Error('sync registry read must not run'); },
        getShellValueAsync: async () => { asyncCalls++; return '"C:/Orbitals/bin/MeuHubShellHost.exe" shell'; },
        setShellValue() {}, clearShellValue() {}
      },
      explorerAdapter: { isShellRunning: async () => true },
      powerAdapter: { getActiveScheme: async () => null, listSchemes: async () => [], setActiveScheme: async () => true }
    });
    const [a, b] = await Promise.all([mgr.getState(), mgr.getState()]);
    const c = await mgr.getState();
    assert.equal(asyncCalls, 1, 'one registry query for the start-up and the screen asks in a row');
    assert.equal(a.config.shellBootEnabled, true);
    assert.equal(b.session.shellRegistered, true);
    assert.equal(c.config.shellBootEnabled, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('fork auto-updater quitApp calls markUpdaterRestart so Console Boot never drops to Windows during update', async () => {
  const indexSrc = fs.readFileSync(path.join(ROOT, 'main', 'fork', 'index.js'), 'utf8');
  const m = indexSrc.match(/createAutoUpdaterManager\(\{[\s\S]{0,1200}?quitApp:\s*\(\)\s*=>\s*\{([\s\S]*?)\}/);
  assert.ok(m, 'quitApp found inside createAutoUpdaterManager wiring');
  assert.ok(m[1].includes('markUpdaterRestart()'), 'quitApp must call markUpdaterRestart() before app.quit()');

  const dir = mkTempDir();
  try {
    let detachedCalled = false;
    const mgr = createConsoleBootManager({
      dataDir: dir,
      platform: 'win32',
      argv: ['Orbitals Game.exe', '--console-shell-boot'],
      explorerAdapter: {
        isShellRunning: async () => false,
        startExplorer: async () => { throw new Error('Explorer must not start on updater restart'); },
        ensureDetached: () => { detachedCalled = true; return true; }
      }
    });
    mgr.markUpdaterRestart();
    assert.ok(fs.existsSync(path.join(dir, 'pending-restart.flag')), 'pending-restart.flag written');
    const r = await mgr.ensureDesktopBeforeQuit({ reason: 'update' });
    assert.equal(r.skipped, true);
    assert.equal(r.explorerStarted, false);
    assert.equal(mgr.ensureDesktopDetachedIfNeeded({ isPowerAction: false }), false);
    assert.equal(detachedCalled, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// Bug do ROG Ally (09/12/2026): app de inicialização em pasta com espaço não abria pelo `start "" /min "..."`.
test('cmdStartArgs abre um programa numa pasta com espaço, minimizado, como o app dispara', { skip: process.platform !== 'win32' }, async () => {
  const { cmdStartArgs } = require(path.join(ROOT, 'main/fork/console-boot.js'));
  const { spawn } = require('node:child_process');
  const dir = path.join(mkTempDir(), 'Program Files', 'ASUS Teste');
  fs.mkdirSync(dir, { recursive: true });
  const marker = path.join(dir, 'abriu.txt');
  const bat = path.join(dir, 'app teste.bat');
  fs.writeFileSync(bat, `@echo off\r\necho ok %1> "${marker}"\r\nexit\r\n`);
  const cmd = path.join(process.env.WINDIR || 'C:\Windows', 'System32', 'cmd.exe');
  spawn(cmd, cmdStartArgs(`start "" /min "${bat}" arg1`), { cwd: dir, windowsHide: true, detached: true, stdio: 'ignore', windowsVerbatimArguments: true }).unref();
  const t0 = Date.now();
  while (!fs.existsSync(marker) && Date.now() - t0 < 8000) await new Promise(r => setTimeout(r, 100));
  assert.ok(fs.existsSync(marker), 'o .bat na pasta com espaço não rodou');
  assert.match(fs.readFileSync(marker, 'utf8'), /ok arg1/);
});

test('detecção: Armoury Crate (Store) e Lossless Scaling entram ligados uma vez; removido não volta', async () => {
  const dir = mkTempDir();
  let calls = 0;
  const found = [
    { key: 'armourycrate', name: 'Armoury Crate', aumid: 'B9ECED6F.ArmouryCrateSE_qmba6cd70vzyy!App', procName: 'ArmouryCrateSE' },
    { key: 'commandcenter', name: 'Command Center', aumid: 'B9ECED6F.ASUSCommandCenter_qmba6cd70vzyy!App', procName: 'CommandCenter' },
    { key: 'lossless', name: 'Lossless Scaling', path: 'D:\SteamLibrary\steamapps\common\Lossless Scaling\LosslessScaling.exe' }
  ];
  const mk = () => createConsoleBootManager({ dataDir: dir, platform: 'win32', registryAdapter: { getShellValue: () => '', setShellValue() {}, clearShellValue() {} },
    powerAdapter: { getActiveScheme: async () => null }, explorerAdapter: { isShellRunning: async () => true },
    startupDetector: async () => { calls++; return found; } });
  const m = mk();
  const added = await m.addDetectedStartupApps();
  assert.deepEqual(added, ['Armoury Crate', 'Command Center', 'Lossless Scaling']);
  const apps = (await m.getState()).config.customStartupApps;
  assert.equal(apps.length, 3);
  assert.equal(apps[0].aumid, 'B9ECED6F.ArmouryCrateSE_qmba6cd70vzyy!App');
  assert.equal(apps[0].enabled, true);
  assert.equal(apps[1].autoKey, 'commandcenter');
  assert.equal(apps[2].startMinimized, true);
  // o dono tira o Armoury Crate: na próxima abertura ele não volta e a detecção nem roda de novo
  m.removeCustomStartupApp(apps[0].id);
  const m2 = mk();
  m2.loadConfig ? m2.loadConfig() : null;
  assert.deepEqual(await m2.addDetectedStartupApps(), []);
  assert.equal(calls, 1);
});

test('parseAppxLine aceita só nome de família e id válidos', () => {
  const { parseAppxLine } = require(path.join(ROOT, 'main/fork/startup-app-detect.js'));
  assert.deepEqual(parseAppxLine('B9ECED6F.ArmouryCrateSE_qmba6cd70vzyy|App|ArmouryCrateSE.exe\r\n'),
    { key: 'armourycrate', name: 'Armoury Crate', aumid: 'B9ECED6F.ArmouryCrateSE_qmba6cd70vzyy!App', procName: 'ArmouryCrateSE' });
  assert.equal(parseAppxLine(''), null);
  assert.equal(parseAppxLine('x" & calc|App|a.exe'), null);
});

test('parseAppxLine: Command Center do ROG Ally com a própria chave', () => {
  const { parseAppxLine, COMMAND_CENTER } = require(path.join(ROOT, 'main/fork/startup-app-detect.js'));
  assert.deepEqual(parseAppxLine('B9ECED6F.ASUSCommandCenter_qmba6cd70vzyy|App|CommandCenter.exe\r\n', COMMAND_CENTER),
    { key: 'commandcenter', name: 'Command Center', aumid: 'B9ECED6F.ASUSCommandCenter_qmba6cd70vzyy!App', procName: 'CommandCenter' });
});

// ROG Ally (14/12/2026): ativa app da Store com opção 2 (AO_NOERRORUI) via fireStoreActivation sem await/timeout,
// espera a janela visível por até 60 s (~27 s a frio sem Explorer), não reativa enquanto o processo existe e traz para a frente.
test('app da Store: usa opção 2 (AO_NOERRORUI) e nunca 4 nem 6; sem explorerAdapter solto', () => {
  const { STORE_ACTIVATE_PS } = require(path.join(ROOT, 'main/fork/console-boot.js'));
  assert.match(STORE_ACTIVATE_PS, /ActivateApplication\(id, null, 2, out pid\)/, 'ativa com AO_NOERRORUI (0x2)');
  assert.doesNotMatch(STORE_ACTIVATE_PS, /ActivateApplication\(id, null, [46], out pid\)/, 'não usa 0x4 nem 0x6 (retornam 0x80070005)');
  const src = fs.readFileSync(path.join(ROOT, 'main/fork/console-boot.js'), 'utf8');
  assert.doesNotMatch(src, /(?<!options\.)\bexplorerAdapter\b/, 'nenhum uso solto de explorerAdapter sem options.');
});

test('app da Store: activateStoreOnce roda SEM storeActivator (execFile simulado) sem ReferenceError', async () => {
  const dir = mkTempDir();
  try {
    const calls = [];
    const m = createConsoleBootManager({
      dataDir: dir,
      platform: 'win32',
      registryAdapter: { getShellValue: () => '', setShellValue() {}, clearShellValue() {} },
      powerAdapter: { getActiveScheme: async () => null },
      explorerAdapter: { isShellRunning: async () => false },
      execFileFn: (file, args, opts, cb) => {
        calls.push({ file, args, env: opts && opts.env });
        cb(null, 'PID 12816\r\n', '');
      }
    });
    const res = await m.activateStoreOnce({ name: 'Armoury Crate', aumid: 'B9ECED6F.ArmouryCrateSE_qmba6cd70vzyy!App' });
    assert.deepEqual(res, { ok: true, pid: 12816 });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].env.ORB_AUMID, 'B9ECED6F.ArmouryCrateSE_qmba6cd70vzyy!App');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// [FORK] Armoury Crate no boot console (dono, 14/12/2026; revisto em 20/12/2026): vigia de 45/60/60 s. Sem
// Explorer ele pode nunca mostrar janela, mas o processo de pé já faz o M1/M2 funcionarem: nunca é encerrado.
function storeRig({ windowAt = () => false, procAt = () => false, activation = () => ({ ok: true, pid: 4242 }), gameRunning = false, item: itemOverride = null } = {}) {
  const dir = mkTempDir();
  const st = { clock: 0, activations: 0, kills: [], fronted: [], logs: [], suppress: [] };
  const m = createConsoleBootManager({
    dataDir: dir,
    platform: 'win32',
    registryAdapter: { getShellValue: () => '', setShellValue() {}, clearShellValue() {} },
    powerAdapter: { getActiveScheme: async () => null },
    explorerAdapter: { isShellRunning: async () => false },
    storeActivator: async () => { st.activations++; return activation(st); },
    processLister: async () => (procAt(st) ? ['armourycratese.service', 'armourycratese', 'commandcenter'] : ['armourycratese.service']),
    processKiller: async name => { st.kills.push({ name, at: st.clock }); return [5150]; },
    storeWindowFinder: async () => (windowAt(st) ? 777 : 0),
    windowFronter: async h => { st.fronted.push(h); return true; },
    suppressFocusReclaim: ms => st.suppress.push(ms),
    log: (...x) => st.logs.push(x.join(' '))
  });
  if (gameRunning) m.onGameStart('jogo-x');
  const item = itemOverride || { name: 'Armoury Crate', aumid: 'B9ECED6F.ArmouryCrateSE_qmba6cd70vzyy!App', procName: 'ArmouryCrateSE' };
  const run = () => m.activateStoreApp(item, { now: () => st.clock, sleep: async ms => { st.clock += ms; await new Promise(r => setImmediate(r)); } });
  return { st, run, done: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

test('app da Store (a): processo de pé sem janela fica em segundo plano aos 45 s, sem encerrar', async () => {
  const r = storeRig({ procAt: st => st.clock >= 2000 });
  try {
    assert.equal(await r.run(), true);
    assert.equal(r.st.activations, 1);
    assert.equal(r.st.kills.length, 0, 'nunca encerra o Armoury Crate');
    assert.equal(r.st.clock, 45000);
    assert.ok(r.st.logs.some(l => l.includes('store app running without visible window after 45 s, left in background: Armoury Crate')));
    assert.equal(r.st.fronted.length, 0);
  } finally { r.done(); }
});

test('app da Store (b): processo "already present" sem janela não é reativado nem encerrado', async () => {
  const r = storeRig({ procAt: () => true });
  try {
    assert.equal(await r.run(), true);
    assert.ok(r.st.logs.some(l => l.includes('store app process already present, waiting for visible window: Armoury Crate')));
    assert.equal(r.st.activations, 0);
    assert.equal(r.st.kills.length, 0);
  } finally { r.done(); }
});

test('app da Store (c): 0x80040900 com o processo de pé conta como rodando, sem esperar o resto', async () => {
  const r2 = storeRig({ procAt: st => st.activations >= 1, activation: () => ({ ok: false, error: 'ERR 0x80040900' }) });
  try {
    assert.equal(await r2.run(), true);
    assert.equal(r2.st.kills.length, 0);
    assert.ok(r2.st.clock < 45000, 'não espera os 45 s depois do erro');
    assert.ok(r2.st.logs.some(l => l.includes('(activation 0x80040900), left in background: Armoury Crate')));
  } finally { r2.done(); }
});

test('app da Store (d): processo que nunca sobe: 3 tentativas, desiste e ativa uma última vez, sem laço infinito', async () => {
  const r = storeRig({ procAt: () => false });
  try {
    assert.equal(await r.run(), false);
    await new Promise(res => setImmediate(res));
    assert.equal(r.st.clock, 165000, '45 s + 60 s + 60 s');
    assert.ok(r.st.logs.some(l => l.includes('store app not started (process not running after 45 s), retry 2/3: Armoury Crate')));
    assert.ok(r.st.logs.some(l => l.includes('store app gave up after 3 attempts') && l.includes('proc=no')));
    assert.equal(r.st.activations, 4, '3 tentativas + 1 ativação final sem vigia');
    assert.ok(r.st.logs.some(l => l.includes('store app final activation, left in background without watchdog: Armoury Crate')));
    assert.equal(r.st.kills.length, 0);
  } finally { r.done(); }
});

// (dono, 21/12/2026) Boot de 23:13 no Ally: o vigia deu o app como "left in background" e o Windows o encerrou em
// seguida, sem Explorer. M1/M2 mudos e nada no log. FALHA CONHECIDA: tire o todo junto com o conserto.
test('M1/M2: Armoury Crate que morre depois de subir não pode contar como sucesso', { todo: 'sem Explorer o app morre e o vigia não vê; conserto pendente (docs/ALLY-MODO-CONTROLE-PLAN.md)' }, async () => {
  const r = storeRig({ procAt: st => st.clock >= 2000 && st.clock < 46000 });
  try {
    const ok = await r.run();
    assert.ok(ok === false || r.st.clock > 46000, `o vigia parou de olhar aos ${r.st.clock / 1000} s e registrou sucesso`);
  } finally { r.done(); }
});

// (dono, 20/12/2026) Sem Explorer o Armoury Crate leva ~27 s a frio para mostrar a janela
test('app da Store (a2): janela aos 30 s na 1ª tentativa vem para a frente', async () => {
  const r = storeRig({ procAt: st => st.clock >= 2000, windowAt: st => st.clock >= 30000 });
  try {
    assert.equal(await r.run(), true);
    assert.equal(r.st.activations, 1);
    assert.deepEqual(r.st.fronted, [777]);
    assert.equal(r.st.suppress[r.st.suppress.length - 1], 5000, 'trava de foco só quando a janela aparece');
  } finally { r.done(); }
});

test('app da Store (g): Command Center sobe junto mas a janela não vem para a frente', async () => {
  const r = storeRig({
    procAt: () => false, windowAt: st => st.clock >= 5000,
    item: { name: 'Command Center', aumid: 'B9ECED6F.ASUSCommandCenter_qmba6cd70vzyy!App', procName: 'CommandCenter', autoKey: 'commandcenter' }
  });
  try {
    assert.equal(await r.run(), true);
    assert.equal(r.st.fronted.length, 0);
    assert.ok(r.st.logs.some(l => l.includes('store app window visible after 5 s, left in background: Command Center')));
  } finally { r.done(); }
});

test('app da Store (e): janela aparece na 1ª tentativa e nenhum processo é encerrado', async () => {
  const r = storeRig({ procAt: st => st.clock >= 2000, windowAt: st => st.clock >= 9000 });
  try {
    assert.equal(await r.run(), true);
    assert.equal(r.st.kills.length, 0);
    assert.equal(r.st.activations, 1);
    assert.ok(r.st.logs.some(l => l.includes('store app window visible after 9 s: Armoury Crate')));
  } finally { r.done(); }
});

test('fireStoreActivation: linha ERR 0x8027025A do guardião vira outcome com o código', async () => {
  const { EventEmitter } = require('node:events');
  const dir = mkTempDir();
  try {
    let child;
    const m = createConsoleBootManager({
      dataDir: dir, platform: 'win32', forcePsActivator: true,
      registryAdapter: { getShellValue: () => '', setShellValue() {}, clearShellValue() {} },
      powerAdapter: { getActiveScheme: async () => null },
      explorerAdapter: { isShellRunning: async () => false },
      spawnFn: () => { child = new EventEmitter(); child.stdout = new EventEmitter(); child.stderr = new EventEmitter(); child.unref = () => {}; return child; },
      log: () => {}
    });
    const f = m.fireStoreActivation('B9ECED6F.ArmouryCrateSE_qmba6cd70vzyy!App', 'Armoury Crate');
    child.stdout.emit('data', 'ERR 0x8027025A\r\n');
    assert.deepEqual(await f.outcome, { err: '0x8027025A' });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('app da Store: outro app sem janela (bandeja, título diferente) fica em segundo plano, nunca encerrado', async () => {
  const dir = mkTempDir();
  try {
    const st = { clock: 0, kills: 0, acts: 0 };
    const mgr = createConsoleBootManager({
      dataDir: dir, platform: 'win32',
      registryAdapter: { getShellValue: () => '', setShellValue() {}, clearShellValue() {} },
      powerAdapter: { getActiveScheme: async () => null },
      explorerAdapter: { isShellRunning: async () => false },
      storeActivator: async () => { st.acts++; return { ok: true, pid: 1 }; },
      processLister: async () => ['outroapp'],
      processKiller: async () => { st.kills++; return [1]; },
      storeWindowFinder: async () => 0,
      log: () => {}
    });
    const ok = await mgr.activateStoreApp({ name: 'Outro', aumid: 'Pub.Outro_abc123!App', procName: 'OutroApp' }, { now: () => st.clock, sleep: async ms => { st.clock += ms; } });
    assert.equal(ok, true);
    assert.equal(st.kills, 0);
    assert.equal(st.acts, 0, 'processo já de pé: não ativa por cima');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('app da Store: com jogo aberto, a janela fica aberta mas não vem para a frente', async () => {
  const r = storeRig({ gameRunning: true, procAt: () => true, windowAt: st => st.clock >= 4000 });
  try {
    assert.equal(await r.run(), true);
    assert.equal(r.st.fronted.length, 0);
    assert.ok(r.st.logs.some(l => l.includes('left in background (game running)')));
  } finally { r.done(); }
});

test('boot console: app da Store espera storeAppBootDelaySec; app Win32 abre na hora', { skip: process.platform !== 'win32' }, async () => {
  const dir = mkTempDir();
  const logs = [];
  try {
    fs.writeFileSync(path.join(dir, 'console-boot.json'), JSON.stringify({ storeAppBootDelaySec: 45, customStartupApps: [
      { name: 'Armoury Crate', aumid: 'B9ECED6F.ArmouryCrateSE_qmba6cd70vzyy!App', procName: 'ArmouryCrateSE', enabled: true },
      { name: 'App de teste', path: path.join(dir, 'nao-existe.exe'), enabled: true }
    ] }));
    const mgr = createConsoleBootManager({
      dataDir: dir, platform: 'win32', argv: ['electron.exe', '.', '--console-shell-boot'], startupAppsDelayMs: 0,
      log: (...a) => logs.push(a.join(' ')),
      startupDetector: async () => [],
      processLister: async () => [],
      storeWindowFinder: async () => 0,
      storeActivator: async () => { throw new Error('não deveria ativar antes do atraso'); },
      compilerAdapter: () => path.join(dir, 'bin', 'x.exe'),
      registryAdapter: { getShellValue: () => '', setShellValue: () => {}, clearShellValue: () => {} },
      explorerAdapter: { isShellRunning: async () => true },
      powerAdapter: { getActiveScheme: async () => null, listSchemes: async () => [], setActiveScheme: async () => true }
    });
    assert.equal((await mgr.getState()).config.storeAppBootDelaySec, 45);
    await mgr.startup();
    const until = Date.now() + 15000;
    while (Date.now() < until && !logs.some(l => /store app delayed/.test(l))) await new Promise(r => setTimeout(r, 100));
    assert.ok(logs.some(l => l.includes('store app delayed 45 s after boot: Armoury Crate')));
    assert.ok(logs.some(l => /App de teste/.test(l)), 'o app Win32 é tentado sem esperar');
    assert.ok(!logs.some(l => /activation (failed|returned)/.test(l)));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('app da Store: saída vazia com código 0 registra powershell exited without output', async () => {
  const { EventEmitter } = require('node:events');
  const dir = mkTempDir();
  try {
    const logs = [];
    let spawnedChild = null;
    let spawnedOpts = null;
    const m = createConsoleBootManager({
      dataDir: dir,
      platform: 'win32',
      registryAdapter: { getShellValue: () => '', setShellValue() {}, clearShellValue() {} },
      powerAdapter: { getActiveScheme: async () => null },
      explorerAdapter: { isShellRunning: async () => false },
      spawnFn: (_file, _args, opts) => {
        spawnedOpts = opts;
        const c = new EventEmitter();
        c.stdout = new EventEmitter();
        c.stderr = new EventEmitter();
        c.unref = () => {};
        spawnedChild = c;
        return c;
      },
      log: (...a) => logs.push(a.join(' '))
    });

    m.fireStoreActivation('B9ECED6F.ArmouryCrateSE_qmba6cd70vzyy!App', 'Armoury Crate');
    assert.notEqual(spawnedOpts.detached, true, 'fireStoreActivation nunca passa detached: true');
    spawnedChild.emit('exit', 0, null);
    await new Promise(r => setTimeout(r, 20));
    assert.ok(
      logs.some(l => l.includes('store app activation failed: Armoury Crate | powershell exited without output | code=0 | explorer=no')),
      `esperava log de saída vazia, obteve: ${logs.join(' ; ')}`
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('MeuHubShellHost.exe responde --find-window 0 e --activate-app sem detached: true', { skip: process.platform !== 'win32' }, () => {
  const { EventEmitter } = require('node:events');
  const dir = mkTempDir();
  try {
    const exe = compileShellHostExe(path.join(dir, 'bin'));
    const out = execFileSync(exe, ['--find-window', '__JanelaQueNaoExisteOrbitals999__'], { encoding: 'utf8' }).trim();
    assert.equal(out, '0');
    // --activate-app com AUMID vazio imprime ERR 0x80070057 e retorna exit code 1 (valida compilação COM)
    let errOut = '';
    try { execFileSync(exe, ['--activate-app', ''], { encoding: 'utf8' }); } catch (e) { errOut = String(e.stdout || '').trim(); }
    assert.match(errOut, /^ERR 0x80070057/i);
    // Com guardião compilado presente em bin/, fireStoreActivation usa --activate-app direto sem detached
    let gotCall = null;
    const m = createConsoleBootManager({
      dataDir: dir,
      platform: 'win32',
      registryAdapter: { getShellValue: () => '', setShellValue() {}, clearShellValue() {} },
      powerAdapter: { getActiveScheme: async () => null },
      explorerAdapter: { isShellRunning: async () => true },
      spawnFn: (file, args, opts) => {
        gotCall = { file, args, opts };
        const c = new EventEmitter();
        c.stdout = new EventEmitter();
        c.stderr = new EventEmitter();
        c.unref = () => {};
        return c;
      }
    });
    m.fireStoreActivation('B9ECED6F.ArmouryCrateSE_qmba6cd70vzyy!App', 'Armoury Crate');
    assert.equal(gotCall.file, exe);
    assert.deepEqual(gotCall.args, ['--activate-app', 'B9ECED6F.ArmouryCrateSE_qmba6cd70vzyy!App']);
    assert.notEqual(gotCall.opts.detached, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('padwatch: suppressFocusReclaim bloqueia focusWindow, focusOnce e focusPending', () => {
  const padwatch = require(path.join(ROOT, 'main/padwatch.js'));
  padwatch.suppressFocusReclaim(5000);
  assert.equal(padwatch.isFocusReclaimSuppressed(), true);
  assert.equal(padwatch.focusWindow('12345'), false);
  assert.equal(padwatch.focusOnce('12345'), false);
  assert.equal(padwatch.focusPending(), false);
  padwatch.suppressFocusReclaim(0);
  assert.equal(padwatch.isFocusReclaimSuppressed(), false);
});

// [FORK] 14/12/2026: aberto pela área de trabalho (sem --console-shell-boot), nenhum app de inicialização abre
async function startupRun(argv) {
  const dir = mkTempDir();
  const logs = [];
  let detected = 0;
  try {
    fs.writeFileSync(path.join(dir, 'console-boot.json'), JSON.stringify({ customStartupApps: [{ name: 'App de teste', path: path.join(dir, 'nao-existe.exe'), enabled: true }] }));
    const mgr = createConsoleBootManager({
      dataDir: dir, platform: 'win32', argv, startupAppsDelayMs: 0,
      log: (...a) => logs.push(a.join(' ')),
      startupDetector: async () => { detected++; return []; },
      compilerAdapter: () => path.join(dir, 'bin', 'x.exe'),
      registryAdapter: { getShellValue: () => '', setShellValue: () => {}, clearShellValue: () => {} },
      explorerAdapter: { isShellRunning: async () => true },
      powerAdapter: { getActiveScheme: async () => null, listSchemes: async () => [], setActiveScheme: async () => true }
    });
    await mgr.startup();
    // com o boot console espera a tentativa (o tasklist pode demorar sob carga); sem ele, dá um tempo para algo aparecer
    const until = Date.now() + (argv.includes('--console-shell-boot') ? 15000 : 1500);
    while (Date.now() < until && !logs.some(l => /App de teste/.test(l))) await new Promise(r => setTimeout(r, 100));
    return { detected, tried: logs.some(l => /App de teste/.test(l)) };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test('console-boot: aberto pela área de trabalho, startup() não inicia nenhum app de customStartupApps', async () => {
  const r = await startupRun(['electron.exe', '.']);
  assert.equal(r.detected, 0);
  assert.equal(r.tried, false);
});

test('console-boot: com --console-shell-boot, startup() detecta e inicia os apps de inicialização', { skip: process.platform !== 'win32' }, async () => {
  const r = await startupRun(['electron.exe', '.', '--console-shell-boot']);
  assert.equal(r.detected, 1);
  assert.equal(r.tried, true);
});

test('guardião recebe as teclas de volume de verdade, segura repetindo e solta ao sair', { skip: process.platform !== 'win32' }, t => {
  const { testarTeclasVolume, ESPERADO } = require(path.join(ROOT, 'scripts/regressao/teclas-volume.cjs'));
  const r = testarTeclasVolume(SHELL_HOST_CS, { vezes: 2 });
  if (r.status === 'sem-csc') { t.skip('sem csc do .NET'); return; }
  // ocupado na 1ª vez: outro programa segura as teclas (boot console aberto). Na 2ª seria o guardião que não soltou
  if (r.status === 'ocupado' && r.vez === 1) { t.skip('teclas em uso por outro programa: ' + r.detalhe); return; }
  assert.equal(r.status, 'ok', 'o guardião registra as três teclas e solta ao sair: ' + (r.detalhe || ''));
  assert.equal(r.steps, ESPERADO.steps, 'passo de 2, sem passar de 0 e 100');
  assert.equal(r.keys, ESPERADO.keys, 'cada toque chega uma vez; segurado repete, menos o mudo');
});

test('guardião atende as teclas de volume antes de abrir o Orbitals, só no caminho sem Explorer', () => {
  const main = SHELL_HOST_CS.slice(SHELL_HOST_CS.indexOf('private static int Main('));
  const explorerUp = main.indexOf('if (IsExplorerShellRunning()) return 0;');
  const start = main.indexOf('StartVolumeKeys();');
  const launch = main.indexOf('Process hub = LaunchHub(');
  assert.ok(explorerUp > 0 && explorerUp < start, 'com o Explorer de pé o guardião sai antes de pegar as teclas');
  assert.ok(start < launch, 'as teclas valem desde o login, antes da janela do Orbitals');
  for (const vk of ['VK_VOLUME_UP', 'VK_VOLUME_DOWN', 'VK_VOLUME_MUTE']) {
    assert.match(SHELL_HOST_CS, new RegExp(`RegisterHotKey\\(IntPtr\\.Zero, ${vk},`));
  }
  assert.match(SHELL_HOST_CS, /t\.IsBackground = true;/, 'a thread não segura o guardião aberto quando o Explorer sobe');
});
