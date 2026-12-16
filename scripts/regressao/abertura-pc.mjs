import { _electron } from 'playwright-core';
import { mkdir, copyFile, mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const tema = process.argv[2] || 'console';
const id = 'pc';
const files = [];
assert.ok(['console', 'padrao'].includes(tema));
const dados = await mkdtemp(path.join(tmpdir(), 'orbitals-' + id + '-'));
console.log(dados);
const cache = path.join(dados, 'pc-cover-cache');
await mkdir(cache);
const samples = process.argv.slice(3, 10);
if (!samples.length) samples.push('renderer/fork/logos/ps2.png');
for (const sample of samples) {
  const file = path.join(cache, files.length + path.extname(sample));
  await copyFile(sample, file);
  files.push('bsfile://local/' + encodeURIComponent(file));
}
assert.ok((await readFile('main.js', 'utf8')).includes('process.env.ORBITALS_DATA_DIR'));
const ui = {
  bootAnim: true,
  luckyThemeEnabled: false,
  updateCheck: false,
  forkTheme: tema,
  startMode: tema === 'console' ? 'console' : 'desktop',
  startFullscreen: false,
  autoCovers: false,
  autoManuals: false,
  language: 'pt',
  lastSeenVersion: JSON.parse(await readFile('package.json', 'utf8')).version,
};
await writeFile(path.join(dados, 'config.json'), JSON.stringify({ setupDone: true, ui }));
const env = { ...process.env, ORBITALS_DATA_DIR: dados };
delete env.ELECTRON_RUN_AS_NODE;
const app = await _electron.launch({ args: ['.', '--windowed', '--mute-audio'], env });
try {
  const page =
    app.windows().find((w) => w.url().includes('index.html')) ||
    (await app.waitForEvent('window', (w) => w.url().includes('index.html')));
  page.on('console', (msg) => {
    if (/boot-anim|cena 3D|WebGL.*error/i.test(msg.text())) console.log(msg.text().slice(0, 200));
  });
  await page.waitForFunction(() => window.FORK_BOOT_ANIM?.enabled(), null, { timeout: 45000 });
  assert.equal(await page.evaluate(() => FORK_HUB.getTheme()), tema);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.waitForTimeout(2000);
  await page.evaluate(() => {
    // Fixa a pose da captura mesmo em renderização por software.
    const build = FORK_BOOT_PC.build;
    FORK_BOOT_PC.build = (scene, camera, opts, ...rest) => {
      const draw = build(scene, camera, opts, ...rest);
      const pose = { steam: 1.28, recomp: 2.2, local: 2.32 }[opts.pc];
      return (step, progress) => draw(step, step === 5 ? progress : Math.min(progress, pose / 5.25));
    };
    document.getElementById('forkHub')?.classList.remove('open');
    document.querySelector('[data-upd="later"]')?.click();
  });
  for (const source of ['steam', 'recomp', 'local']) {
    const artLoaded =
      source === 'steam' &&
      page.waitForResponse((response) => response.url().startsWith(files[0]) && response.ok(), { timeout: 10000 });
    await page.evaluate(
      ({ source, files }) => {
        const games = Array.from({ length: 7 }, (_, i) => ({
          kind: 'steam',
          appid: i + 1,
          id: 'test-' + i,
          title: i === 0 && files.length > 1 ? 'PC' : 'Orbitals ' + (i + 1),
          art: { front: files[i] || '' },
        }));
        const g = { ...games[0], source };
        const s = { id: source, name: source, kind: 'steam', games };
        if (FORK_HUB.getTheme() === 'console') {
          document.getElementById('app').classList.add('launching');
          FORK_CONSOLE_LAUNCH.begin(g, s, {});
        } else {
          document.getElementById('app').classList.add('launching');
          document.getElementById('lTitle').textContent = g.title;
          document.getElementById('lEmu').textContent = source;
          FORK_BOOT_ANIM.playDesktop(g, s, document.getElementById('launch'));
        }
      },
      { source, files },
    );
    if (source === 'steam') await artLoaded;
    await page.waitForSelector('.fkba.is-3d[data-skin="pc"] canvas.fkba-canvas', { timeout: 5000 });
    await page.waitForTimeout(source === 'steam' ? 1450 : 2450);
    await page.evaluate(() => document.querySelector('[data-upd="later"]')?.click());
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(dados, source + '.jpg') });
    assert.deepEqual(errors, []);
    assert.ok(await page.evaluate(() => FORK_BOOT_ANIM.isActive()));
    if (tema === 'console') {
      const steps = await page.locator('[data-fkcl-step]').allTextContents();
      assert.ok(steps[1].includes({ steam: 'Steam', recomp: 'Versão para PC', local: 'Aplicativo' }[source]));
    }
    await page.evaluate((cancel) => (cancel ? FORK_BOOT_ANIM.stop() : FORK_BOOT_ANIM.cut()), source === 'local');
    await page.waitForFunction(() => !document.querySelector('.fkba-root.is-live'));
    console.log(tema, source, 'OK');
  }
  await page.evaluate(() => {
    document.body.classList.add('reduce-motion');
    if (FORK_BOOT_ANIM.play({ kind: 'steam', appid: 42 }, {})) throw Error('movimento reduzido');
  });
  assert.deepEqual(errors, []);
} finally {
  await app.close();
}
