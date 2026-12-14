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
    { key: 'lossless', name: 'Lossless Scaling', path: 'D:\SteamLibrary\steamapps\common\Lossless Scaling\LosslessScaling.exe' }
  ];
  const mk = () => createConsoleBootManager({ dataDir: dir, platform: 'win32', registryAdapter: { getShellValue: () => '', setShellValue() {}, clearShellValue() {} },
    powerAdapter: { getActiveScheme: async () => null }, explorerAdapter: { isShellRunning: async () => true },
    startupDetector: async () => { calls++; return found; } });
  const m = mk();
  const added = await m.addDetectedStartupApps();
  assert.deepEqual(added, ['Armoury Crate', 'Lossless Scaling']);
  const apps = (await m.getState()).config.customStartupApps;
  assert.equal(apps.length, 2);
  assert.equal(apps[0].aumid, 'B9ECED6F.ArmouryCrateSE_qmba6cd70vzyy!App');
  assert.equal(apps[0].enabled, true);
  assert.equal(apps[1].startMinimized, true);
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

// ROG Ally (10/12/2026): `start shell:AppsFolder` sem Explorer era aceito e não abria nada. Agora ativa pelo
// IApplicationActivationManager, confere o processo e tenta de novo uma vez.
test('app da Store: ativa, confere o processo e tenta de novo se não estiver rodando', { skip: process.platform !== 'win32' }, async () => {
  const calls = [];
  const m = createConsoleBootManager({ dataDir: mkTempDir(), platform: 'win32', registryAdapter: { getShellValue: () => '', setShellValue() {}, clearShellValue() {} },
    powerAdapter: { getActiveScheme: async () => null }, explorerAdapter: { isShellRunning: async () => true },
    storeActivator: async aumid => { calls.push(aumid); return calls.length === 1 ? { ok: false, error: 'ERR 0x80270254 sessão não pronta' } : { ok: true, pid: 4321 }; } });
  const item = { name: 'Armoury Crate', aumid: 'B9ECED6F.ArmouryCrateSE_qmba6cd70vzyy!App', procName: 'ProcessoQueNaoExiste123' };
  const ok = await m.activateStoreApp(item, { checkDelayMs: 10, retryDelayMs: 10 });
  assert.equal(calls.length, 2, 'falhou na 1ª e tentou de novo');
  assert.equal(ok, false, 'ativou mas o processo não apareceu: não declara sucesso');
  const ok2 = await m.activateStoreApp({ ...item, procName: 'explorer' }, { checkDelayMs: 10, retryDelayMs: 10 });
  assert.equal(ok2, true, 'processo rodando depois da ativação: sucesso');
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
