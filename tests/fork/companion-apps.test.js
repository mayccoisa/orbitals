'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('events');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  isAllowedDownloadUrl,
  pickPearWindowsAsset,
  detectPearDesktop,
  configurePearApiServer,
  detectDiscordDesktop,
  launchDiscordDesktop,
  createCompanionInstaller
} = require('../../main/fork/companion-apps');

describe('Companion apps detection, auto-config & 1-click installer (companion-apps.js)', () => {
  it('allows only official HTTPS download hosts for Pear Desktop and Discord', () => {
    assert.equal(isAllowedDownloadUrl('https://github.com/pear-devs/pear-desktop/releases/download/v3.9.0/YouTube-Music-Setup-3.9.0.exe', 'pear'), true);
    assert.equal(isAllowedDownloadUrl('https://objects.githubusercontent.com/github-production-release-asset/123', 'pear'), true);
    assert.equal(isAllowedDownloadUrl('https://github.com/other/repo/releases/download/v1/a.exe', 'pear'), false);
    assert.equal(isAllowedDownloadUrl('http://github.com/pear-devs/pear-desktop/a.exe', 'pear'), false);

    assert.equal(isAllowedDownloadUrl('https://discord.com/api/downloads/distributions/app/installers/latest?channel=stable&platform=win&arch=x64', 'discord'), true);
    assert.equal(isAllowedDownloadUrl('https://stable.dl2.discordapp.net/distro/app/stable/win/x64/1.0/DiscordSetup.exe', 'discord'), true);
    assert.equal(isAllowedDownloadUrl('https://evil.example.com/DiscordSetup.exe', 'discord'), false);
  });

  it('picks Windows x64 Setup exe from Pear release assets and skips arm64/blockmap', () => {
    const asset = pickPearWindowsAsset({
      tag_name: 'v3.10.0',
      assets: [
        { name: 'YouTube-Music-arm64.exe', browser_download_url: 'https://github.com/pear-devs/pear-desktop/releases/download/v3.10.0/YouTube-Music-arm64.exe', size: 100 },
        { name: 'YouTube-Music-Setup-3.10.0.exe.blockmap', browser_download_url: 'https://github.com/pear-devs/pear-desktop/releases/download/v3.10.0/YouTube-Music-Setup-3.10.0.exe.blockmap', size: 50 },
        { name: 'YouTube-Music-Web-Setup-3.10.0.exe', browser_download_url: 'https://github.com/pear-devs/pear-desktop/releases/download/v3.10.0/YouTube-Music-Web-Setup-3.10.0.exe', size: 200 },
        { name: 'YouTube-Music-Setup-3.10.0.exe', browser_download_url: 'https://github.com/pear-devs/pear-desktop/releases/download/v3.10.0/YouTube-Music-Setup-3.10.0.exe', size: 95000000 }
      ]
    });
    assert.ok(asset);
    assert.equal(asset.name, 'YouTube-Music-Setup-3.10.0.exe');
    assert.equal(asset.version, 'v3.10.0');
  });

  it('detects Pear Desktop and auto-enables api-server plugin preserving existing config', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-comp-pear-'));
    try {
      const localAppData = path.join(root, 'Local');
      const appData = path.join(root, 'Roaming');
      const exePath = path.join(localAppData, 'Programs', 'youtube-music', 'YouTube Music.exe');
      const cfgDir = path.join(appData, 'YouTube Music');
      fs.mkdirSync(path.dirname(exePath), { recursive: true });
      fs.writeFileSync(exePath, 'stub');
      fs.mkdirSync(cfgDir, { recursive: true });
      fs.writeFileSync(path.join(cfgDir, 'config.json'), JSON.stringify({
        windowBounds: { width: 1200 },
        plugins: { adblocker: { enabled: true } }
      }));

      const env = { LOCALAPPDATA: localAppData, APPDATA: appData };
      const before = detectPearDesktop({ env });
      assert.equal(before.installed, true);
      assert.equal(before.kind, 'pear');
      assert.equal(before.apiPluginEnabled, false);

      await configurePearApiServer({ env });
      const cfgFile = path.join(cfgDir, 'config.json'), lido = () => JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
      // sem música para retomar, a opção pausaria a primeira que a pessoa escolhesse
      assert.equal(lido().plugins['disable-autoplay'], undefined);
      for (const [url, resumeOnStart] of [['https://music.youtube.com/', true], ['https://music.youtube.com/watch?v=a', false], ['https://music.youtube.com/watch?v=a', true]]) {
        fs.writeFileSync(cfgFile, JSON.stringify({ ...lido(), url, options: { resumeOnStart } }));
        await configurePearApiServer({ env });
        assert.equal(!!lido().plugins['disable-autoplay'], resumeOnStart && url.includes('watch'));
      }
      const written = JSON.parse(fs.readFileSync(path.join(cfgDir, 'config.json'), 'utf8'));
      assert.equal(written.windowBounds.width, 1200);
      assert.equal(written.plugins.adblocker.enabled, true);
      assert.equal(written.plugins['api-server'].enabled, true);
      assert.equal(written.plugins['api-server'].port, 26538);
      assert.equal(written.plugins['api-server'].authStrategy, 'NONE');
      // dono, 23/12/2026: o Orbitals abriu e a música já veio tocando. A primeira música carrega pausada
      assert.deepEqual(written.plugins['disable-autoplay'], { enabled: true, applyOnce: true });
      for (const dele of [{ enabled: false }, { enabled: true, applyOnce: false }]) { // a escolha da pessoa fica
        written.plugins['disable-autoplay'] = dele;
        fs.writeFileSync(path.join(cfgDir, 'config.json'), JSON.stringify(written));
        await configurePearApiServer({ env });
        assert.deepEqual(JSON.parse(fs.readFileSync(path.join(cfgDir, 'config.json'), 'utf8')).plugins['disable-autoplay'], dele);
      }

      const after = detectPearDesktop({ env });
      assert.equal(after.apiPluginEnabled, true);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('detects and launches Discord Desktop via Update.exe', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-comp-dc-'));
    try {
      const localAppData = path.join(root, 'Local');
      const updateExe = path.join(localAppData, 'Discord', 'Update.exe');
      fs.mkdirSync(path.dirname(updateExe), { recursive: true });
      fs.writeFileSync(updateExe, 'stub');

      const env = { LOCALAPPDATA: localAppData };
      const st = detectDiscordDesktop({ env });
      assert.equal(st.installed, true);
      assert.equal(st.processName, 'Discord.exe');

      const spawned = [];
      launchDiscordDesktop({
        env,
        spawnFn: (exe, args) => {
          spawned.push({ exe, args });
          return { unref() {} };
        }
      });
      assert.equal(spawned.length, 1);
      assert.equal(spawned[0].exe, updateExe);
      assert.deepEqual(spawned[0].args, ['--processStart', 'Discord.exe']);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('runs 1-click installPear and installDiscord pipelines with progress updates', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-comp-inst-'));
    try {
      const env = {
        LOCALAPPDATA: path.join(root, 'Local'),
        APPDATA: path.join(root, 'Roaming')
      };
      const events = [];
      const spawns = [];

      const fakeFetch = async url => {
        if (url.includes('api.github.com')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              tag_name: 'v3.10.0',
              assets: [
                { name: 'YouTube-Music-Setup-3.10.0.exe', browser_download_url: 'https://github.com/pear-devs/pear-desktop/releases/download/v3.10.0/YouTube-Music-Setup-3.10.0.exe', size: 12 }
              ]
            })
          };
        }
        return {
          ok: true,
          status: 200,
          url,
          headers: { get: () => '12' },
          arrayBuffer: async () => Buffer.from('MZ-installer')
        };
      };

      const fakeSpawn = (exe, args) => {
        spawns.push({ exe, args });
        const ee = new EventEmitter();
        ee.unref = () => {};
        if (args && args[0] === '/S') {
          const installedExe = path.join(env.LOCALAPPDATA, 'Programs', 'youtube-music', 'YouTube Music.exe');
          fs.mkdirSync(path.dirname(installedExe), { recursive: true });
          fs.writeFileSync(installedExe, 'pear');
          setImmediate(() => ee.emit('exit', 0));
        }
        return ee;
      };

      const inst = createCompanionInstaller({
        env,
        tmpDir: path.join(root, 'tmp'),
        fetch: fakeFetch,
        spawn: fakeSpawn,
        onProgress: ev => events.push(ev)
      });

      const pr = await inst.installPear();
      assert.equal(pr.ok, true);
      assert.equal(pr.installed, true);
      assert.equal(inst.getPearStatus().apiPluginEnabled, true);
      assert.ok(events.some(e => e.app === 'pear' && e.stage === 'done'));
      assert.ok(spawns.some(s => s.args && s.args[0] === '/S'));

      const dr = await inst.installDiscord();
      assert.equal(dr.ok, true);
      assert.ok(events.some(e => e.app === 'discord' && e.stage === 'done'));
      assert.ok(spawns.some(s => s.exe.endsWith('orbitals-discord-setup.exe')));

      // ensurePearRunning skips launch if probeFn reports already connected, and launches --start-in-tray if closed
      const countBefore = spawns.length;
      const already = await inst.ensurePearRunning({ probeFn: async () => ({ connected: true }) });
      assert.equal(already.alreadyRunning, true);
      assert.equal(spawns.length, countBefore);

      const started = await inst.ensurePearRunning({ probeFn: async () => ({ connected: false }) });
      assert.equal(started.launched, true);
      assert.equal(spawns[spawns.length - 1].args[0], '--start-in-tray');
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('pauseAfterBackgroundLaunch (Pear resumes the last song on start)', () => {
  const { pauseAfterBackgroundLaunch } = require('../../main/fork/companion-apps');
  const clock = () => { let t = 0; return { now: () => t, sleep: async ms => { t += ms; } }; };

  it('pauses once, the first time the API says it is playing', async () => {
    const c = clock();
    const seq = [null, { connected: false }, { connected: true, playback: { playing: false } }, { connected: true, playback: { playing: true } }];
    let i = 0, pauses = 0;
    const r = await pauseAfterBackgroundLaunch({ probeFn: async () => seq[Math.min(i++, seq.length - 1)], pauseFn: async () => { pauses++; }, ...c });
    assert.equal(r.paused, true);
    assert.equal(pauses, 1);
    assert.equal(r.polls, 4);
  });

  it('a slow start still gets paused, soon after it connects (dono, 23/12/2026: a música tocou 10 s)', async () => {
    const c = clock();
    let pausedAt = 0;
    const r = await pauseAfterBackgroundLaunch({ probeFn: async () => (c.now() < 40000 ? { connected: false } : { connected: true, playback: { playing: true } }), pauseFn: async () => { pausedAt = c.now(); }, ...c });
    assert.equal(r.paused, true);
    assert.ok(pausedAt - 40000 <= 300, `pausou ${pausedAt - 40000} ms depois de conectar`);
  });

  it('leaves alone the song the person started: stops once a loaded song sits paused, or when they use the controls', async () => {
    for (const quem of ['parada', 'controle']) {
      const c = clock();
      let pauses = 0;
      const r = await pauseAfterBackgroundLaunch({
        probeFn: async () => (c.now() < 8000 ? null : { connected: true, playback: quem === 'parada' ? { title: 'Uma', playing: c.now() >= 11000 } : { title: '', playing: c.now() >= 9000 } }),
        pauseFn: async () => { pauses++; }, userActed: () => quem === 'controle' && c.now() >= 8900, ...c });
      assert.deepEqual([r.paused, pauses], [false, 0], quem);
    }
  });

  it('never watches forever when the app does not answer', async () => {
    const c = clock();
    assert.equal((await pauseAfterBackgroundLaunch({ probeFn: async () => null, pauseFn: async () => {}, ...c })).paused, false);
    assert.ok(c.now() <= 91000);
  });

  it('gives up after maxMs when nothing plays, and survives a failing probe', async () => {
    const c = clock();
    let pauses = 0, calls = 0;
    const r = await pauseAfterBackgroundLaunch({ probeFn: async () => { if (++calls === 1) throw new Error('ECONNREFUSED'); return { connected: true, playback: { playing: false } }; }, pauseFn: async () => { pauses++; }, intervalMs: 1000, maxMs: 5000, ...c });
    assert.equal(r.paused, false);
    assert.equal(pauses, 0);
    assert.equal(r.polls, 6); // a que falhou e as 5 depois de conectar
  });
});
