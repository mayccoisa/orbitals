'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const quiverMod = require('../../main/fork/quiver-launcher');
const { createRecompUpdater } = require('../../main/fork/recomp-updater');

test('quiver-launcher: resolve caminhos portáteis, extrai repo GitHub e lê biblioteca instalada', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-quiver-'));
  try {
    const portableRoot = path.join(tmp, 'QuiverPortable');
    const qData = path.join(portableRoot, 'data');
    const appsDir = path.join(portableRoot, 'MyApps');
    const gameDir = path.join(appsDir, 'N64', 'Zelda64Recomp');
    fs.mkdirSync(qData, { recursive: true });
    fs.mkdirSync(gameDir, { recursive: true });
    fs.writeFileSync(path.join(portableRoot, 'portable.txt'), '', 'utf8');
    fs.writeFileSync(path.join(gameDir, 'Zelda64Recompiled.exe'), 'exe-v1', 'utf8');
    fs.writeFileSync(path.join(gameDir, '.quiver-version'), 'v1.2.0\n', 'utf8');

    assert.equal(quiverMod.resolvePortablePath('./MyApps', qData), path.win32.normalize(appsDir));
    assert.equal(quiverMod.extractGithubRepo('github:Zelda64Recomp/Zelda64Recomp', null, null), 'Zelda64Recomp/Zelda64Recomp');

    fs.writeFileSync(path.join(qData, 'apps-folder.json'), JSON.stringify({ path: './MyApps' }), 'utf8');
    fs.writeFileSync(path.join(qData, 'installs.json'), JSON.stringify({
      'zelda64-recomp': {
        version: 'v1.1.0',
        folder: 'Zelda64Recomp',
        group: 'N64',
        executables: ['Zelda64Recompiled.exe'],
        filename: 'Zelda64Recompiled-v1.2.0-Windows.zip',
        playTime: 3600,
        lastPlayed: 1700000000000
      }
    }), 'utf8');
    fs.writeFileSync(path.join(qData, 'library.json'), JSON.stringify([
      {
        id: 'zelda64-recomp',
        slug: 'zelda64-recomp',
        overrides: { name: 'Majora Mask Recomp', consoles: ['N64'] }
      }
    ]), 'utf8');
    fs.writeFileSync(path.join(qData, 'catalog.json'), JSON.stringify({
      'zelda64-recomp': {
        id: 'zelda64-recomp',
        name: 'Zelda 64 Recompiled',
        repository: 'Zelda64Recomp/Zelda64Recomp',
        verified: { version: 'v1.2.1' },
        consoles: ['N64'],
        tags: ['Action', 'Adventure']
      }
    }), 'utf8');

    const res = await quiverMod.readQuiverLibrary(qData);
    assert.equal(res.ok, true);
    assert.equal(res.games.length, 1);
    const g = res.games[0];
    assert.equal(g.id, 'qv-zelda64-recomp');
    assert.equal(g.launcher, 'quiver');
    assert.equal(g.title, 'Majora Mask Recomp');
    assert.equal(g.version, 'v1.2.0'); // .quiver-version prevalece
    assert.equal(g.repo, 'Zelda64Recomp/Zelda64Recomp');
    assert.equal(g.updatable, true);
    assert.equal(g.catalogLatest, 'v1.2.1');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('quiver-launcher + recomp-updater: checa GitHub, atualiza jogo preservando saves e sincroniza installs.json', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-quiver-upd-'));
  try {
    const qData = path.join(tmp, 'quiver');
    const dataDir = path.join(tmp, 'orbitals-data');
    const gameDir = path.join(qData, 'apps', 'StarFox64');
    const saveDir = path.join(gameDir, 'saves');
    fs.mkdirSync(saveDir, { recursive: true });
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(path.join(gameDir, 'StarFox64.exe'), 'old-exe', 'utf8');
    fs.writeFileSync(path.join(saveDir, 'slot1.sav'), 'MEU_SAVE_PRECISO', 'utf8');

    fs.writeFileSync(path.join(qData, 'installs.json'), JSON.stringify({
      'github:HarbourMasters/Starship': {
        version: 'v1.0.0',
        folder: 'StarFox64',
        executables: ['StarFox64.exe'],
        filename: 'Starship-v1.0.0-win64.zip'
      }
    }), 'utf8');
    fs.writeFileSync(path.join(qData, 'library.json'), JSON.stringify([
      { id: 'github:HarbourMasters/Starship', custom: { name: 'Starship (Star Fox 64)' } }
    ]), 'utf8');

    const fakeZipBuf = Buffer.from('FAKE_ZIP_CONTENT_V110');
    const expectedSha = crypto.createHash('sha256').update(fakeZipBuf).digest('hex');

    let quiverRunning = true;
    const fetchMock = async url => {
      if (url.includes('api.github.com')) {
        return {
          ok: true,
          status: 200,
          headers: new Map([['etag', '"e1"'], ['x-ratelimit-remaining', '50']]),
          async json() {
            return [{
              tag_name: 'v1.1.0',
              published_at: '2026-12-01T00:00:00Z',
              assets: [{
                name: 'Starship-v1.1.0-win64.zip',
                browser_download_url: 'https://github.com/HarbourMasters/Starship/releases/download/v1.1.0/Starship-v1.1.0-win64.zip',
                digest: `sha256:${expectedSha}`
              }]
            }];
          }
        };
      }
      return {
        ok: true,
        status: 200,
        url,
        headers: new Map([['content-length', String(fakeZipBuf.length)]]),
        async arrayBuffer() { return fakeZipBuf.buffer.slice(fakeZipBuf.byteOffset, fakeZipBuf.byteOffset + fakeZipBuf.byteLength); }
      };
    };

    const quiver = quiverMod.createQuiverLauncher({
      root: qData,
      dataDir,
      fetchFn: fetchMock,
      isLauncherRunning: async () => quiverRunning
    });

    await quiver.refresh({ force: true });
    assert.equal(typeof (await quiver.findLauncher()), 'string');
    assert.ok(quiver.libraryDir().endsWith('apps'));
    // Deduplicação contra jogo já presente
    assert.equal(quiver.entries([{ exe: path.join(gameDir, 'StarFox64.exe') }]).length, 0);
    assert.equal(quiver.entries().length, 1);

    await quiver.checkRemote();
    const before = quiver.info('qv-github-harbourmasters-starship');
    assert.equal(before.update, true);
    assert.equal(before.latest, 'v1.1.0');

    // Extrator simulado cria nova versão + tenta sobrescrever pasta saves (que deve ser protegida!)
    const extractMock = async (_zip, dest) => {
      fs.mkdirSync(path.join(dest, 'saves'), { recursive: true });
      fs.writeFileSync(path.join(dest, 'StarFox64.exe'), 'new-exe-v110', 'utf8');
      fs.writeFileSync(path.join(dest, 'saves', 'slot1.sav'), 'NAO_SOBRESCREVER', 'utf8');
      return { root: dest };
    };

    const updater = createRecompUpdater({
      quiver,
      dataDir,
      fetchFn: fetchMock,
      extract: extractMock
    });

    assert.equal(updater.pending().length, 1);
    const updRes = await updater.updateOne('qv-github-harbourmasters-starship');
    assert.equal(updRes.ok, true);
    assert.equal(updRes.version, '1.1.0');

    // Novo exe aplicado, save intacto e .quiver-version atualizado
    assert.equal(fs.readFileSync(path.join(gameDir, 'StarFox64.exe'), 'utf8'), 'new-exe-v110');
    assert.equal(fs.readFileSync(path.join(saveDir, 'slot1.sav'), 'utf8'), 'MEU_SAVE_PRECISO');
    assert.equal(fs.readFileSync(path.join(gameDir, '.quiver-version'), 'utf8').trim(), '1.1.0');

    // Enquanto o Quiver estava aberto, installs.json não foi tocado; quando fecha, o flush grava nele!
    assert.equal(JSON.parse(fs.readFileSync(path.join(qData, 'installs.json'), 'utf8'))['github:HarbourMasters/Starship'].version, 'v1.0.0');
    quiverRunning = false;
    await quiver.refresh({ force: true });
    assert.equal(JSON.parse(fs.readFileSync(path.join(qData, 'installs.json'), 'utf8'))['github:HarbourMasters/Starship'].version, '1.1.0');
    assert.equal(quiver.info('qv-github-harbourmasters-starship').update, false);
    await quiver.stop();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
