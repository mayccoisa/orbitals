'use strict';
// [FORK] Testes do atualizador e compilador em segundo plano de Recompilações (main/fork/recomp-updater.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { EventEmitter } = require('events');
const { createRecompLauncher, readLibrary } = require('../../main/fork/recomp-launcher');
const { extractZipSafe } = require('../../main/fork/auto-updater');
const {
  createRecompUpdater,
  pickAsset,
  parseProgressLine,
  resolvePrepareCommand
} = require('../../main/fork/recomp-updater');

function makeZipBuf(entries) {
  const locals = [], centrals = [];
  let off = 0;
  for (const [name, body] of Object.entries(entries)) {
    const data = Buffer.from(body), nm = Buffer.from(name), crc = zlib.crc32(data) >>> 0;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nm.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, nm, data); centrals.push(ch, nm);
    off += 30 + nm.length + data.length;
  }
  const cd = Buffer.concat(centrals), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(centrals.length / 2, 8); end.writeUInt16LE(centrals.length / 2, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]);
}

test('pickAsset escolhe o melhor zip Windows x64 e rejeita URLs fora da allowlist', () => {
  const assets = [
    { name: 'jogo-0.2.0-linux-x64.zip', url: 'https://github.com/a/b/releases/download/v0.2.0/jogo-0.2.0-linux-x64.zip' },
    { name: 'jogo-0.2.0-windows-x64.zip', url: 'https://github.com/a/b/releases/download/v0.2.0/jogo-0.2.0-windows-x64.zip' },
    { name: 'jogo-0.2.0-windows-debug.zip', url: 'https://github.com/a/b/releases/download/v0.2.0/jogo-0.2.0-windows-debug.zip' }
  ];
  assert.equal(pickAsset(assets, 'jogo-0.1.9-windows-x64.zip').name, 'jogo-0.2.0-windows-x64.zip');
  assert.equal(pickAsset([{ name: 'jogo-windows-x64.zip', url: 'https://evil.example/a.zip' }]), null);
});

test('parseProgressLine extrai porcentagem e mensagem das linhas de compilação', () => {
  assert.deepEqual(parseProgressLine('progress 0.128 Recompiling the game code'), { pct: 13, message: 'Recompiling the game code' });
  assert.deepEqual(parseProgressLine('progress 1.000 Done'), { pct: 100, message: 'Done' });
  assert.equal(parseProgressLine('normal log line'), null);
});

test('resolvePrepareCommand expande placeholders, opções e bloqueia path traversal', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-prep-'));
  try {
    const dump = path.join(dir, 'MKW.nup');
    const gameDir = path.join(dir, 'mkw');
    const py = path.join(gameDir, 'setup', 'python', 'python.exe');
    fs.mkdirSync(path.dirname(py), { recursive: true });
    fs.writeFileSync(dump, 'ROM');
    fs.writeFileSync(py, 'MZ');

    const manifest = {
      prepare: {
        program: ['setup/python/python.exe'],
        args: ['{install}/prep.py', '--source={input:game}', '--data', '{data}'],
        options: [
          { id: 'shaders', default: true, args: ['--shaders'] },
          { id: 'gcc', default: false, args: ['--compiler=gcc'] }
        ]
      }
    };
    const ok = resolvePrepareCommand(manifest, { setupInputs: { game: dump }, prepareOpts: { shaders: true, gcc: true } }, gameDir);
    assert.equal(ok.ok, true);
    assert.equal(ok.program, py);
    assert.deepEqual(ok.args, [path.join(gameDir, 'prep.py'), `--source=${dump}`, '--data', path.join(gameDir, 'recompdata'), '--shaders', '--compiler=gcc']);

    // sem dump -> missing_input
    const miss = resolvePrepareCommand(manifest, { setupInputs: { game: path.join(dir, 'sumiu.nup') } }, gameDir);
    assert.equal(miss.ok, false);
    assert.equal(miss.reason, 'missing_input');

    // path traversal no program -> recusado
    const evil = resolvePrepareCommand({ prepare: { program: ['..\\..\\evil.exe'], args: [] } }, {}, gameDir);
    assert.equal(evil.ok, false);
    assert.equal(evil.reason, 'no_program');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('recompUpdater baixa, valida SHA-256, preserva saves, atualiza library.json e compila em fila', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-rupd-'));
  try {
    const root = path.join(dir, 'rl');
    const data = path.join(dir, 'orbitals');
    const gameDir = path.join(dir, 'lib', 'mkw-recomp');
    const dump = path.join(dir, 'MKW.nup');
    fs.mkdirSync(path.join(root, 'cache', 'releases'), { recursive: true });
    fs.mkdirSync(path.join(gameDir, 'saves'), { recursive: true });
    fs.mkdirSync(data, { recursive: true });
    fs.writeFileSync(dump, 'ROM');
    fs.writeFileSync(path.join(gameDir, 'mkw.exe'), 'old-exe');
    fs.writeFileSync(path.join(gameDir, 'obsolete.dll'), 'old');
    fs.writeFileSync(path.join(gameDir, 'saves', 'slot1.sav'), 'meu-save');

    const manifest = {
      format: 1,
      prepare: {
        program: ['build.exe'],
        args: ['--source={input:game}', '--data', '{data}'],
        done: ['{data}/ready']
      }
    };
    const zipBuf = makeZipBuf({
      'mkw.exe': 'new-exe',
      'build.exe': 'MZ-builder',
      'recomplauncher.json': JSON.stringify(manifest),
      'saves/slot1.sav': 'save-vazio-do-zip'
    });
    const sha = crypto.createHash('sha256').update(zipBuf).digest('hex');
    const assetUrl = 'https://github.com/adriadam10/mkw-recomp/releases/download/v0.2.0/mkw-0.2.0-windows-x64.zip';

    fs.writeFileSync(path.join(root, 'cache', 'releases', 'adriadam10__mkw-recomp.json'), JSON.stringify([
      {
        tag_name: 'v0.2.0',
        published_at: '2026-12-20T00:00:00Z',
        assets: [{ name: 'mkw-0.2.0-windows-x64.zip', size: zipBuf.length, digest: `sha256:${sha}`, browser_download_url: assetUrl }]
      },
      { tag_name: 'v0.1.0', published_at: '2026-12-01T00:00:00Z', assets: [] }
    ]));
    fs.writeFileSync(path.join(root, 'library.json'), JSON.stringify({
      format: 4,
      settings: { library_dir: path.join(dir, 'lib') },
      installed: {
        'mkw-recomp': {
          id: 'mkw-recomp',
          name: 'MKW Recomp',
          repo: 'adriadam10/mkw-recomp',
          tag: 'v0.1.0',
          version: '0.1.0',
          path: gameDir,
          exe: 'mkw.exe',
          asset: 'mkw-0.1.0-windows-x64.zip',
          files: ['mkw.exe', 'obsolete.dll'],
          setup_inputs: { game: dump },
          rebuild_after_update: true
        }
      }
    }));

    const recomp = createRecompLauncher({ root, dataDir: data, read: readLibrary, setTimer: () => null, clearTimer: () => {} });
    await recomp.refresh();
    assert.equal(recomp.entries()[0].update, true);

    const spawned = [];
    const progressEvents = [];
    const doneEvents = [];
    const fakeSpawn = (bin, argv, opts) => {
      spawned.push({ bin, argv, cwd: opts.cwd });
      const child = new EventEmitter();
      child.stdout = new EventEmitter();
      child.stderr = new EventEmitter();
      child.kill = () => {};
      setImmediate(() => {
        child.stdout.emit('data', 'progress 0.500 Compiling shaders\n');
        child.emit('close', 0);
      });
      return child;
    };

    const updater = createRecompUpdater({
      recomp,
      dataDir: data,
      fetchFn: async () => ({ ok: true, status: 200, url: assetUrl, headers: { get: () => String(zipBuf.length) }, arrayBuffer: async () => zipBuf }),
      extract: extractZipSafe,
      isGameRunning: () => false,
      isLauncherRunning: async () => false,
      spawnFn: fakeSpawn,
      onProgress: st => progressEvents.push(st),
      onDone: s => doneEvents.push(s)
    });

    const summary = await updater.updateAll();
    assert.equal(summary.ok, true);
    assert.equal(summary.updated, 1);
    assert.equal(summary.compiled, 1);
    assert.equal(fs.readFileSync(path.join(gameDir, 'mkw.exe'), 'utf8'), 'new-exe');
    assert.equal(fs.readFileSync(path.join(gameDir, 'saves', 'slot1.sav'), 'utf8'), 'meu-save'); // save preservado!
    assert.equal(fs.existsSync(path.join(gameDir, 'obsolete.dll')), false); // arquivo antigo removido!
    assert.equal(spawned.length, 1);
    assert.ok(progressEvents.some(e => e.phase === 'compiling' && e.pct === 50));
    assert.equal(doneEvents.length, 1);

    const updatedLib = JSON.parse(fs.readFileSync(path.join(root, 'library.json'), 'utf8'));
    assert.equal(updatedLib.installed['mkw-recomp'].tag, 'v0.2.0');
    assert.equal(updatedLib.installed['mkw-recomp'].prev_tag, 'v0.1.0');
    assert.equal(updatedLib.installed['mkw-recomp'].set_up, 'v0.2.0');
    assert.ok(fs.existsSync(path.join(root, 'library.json.orbitals.bak')));
    assert.equal(recomp.entries()[0].update, false);
    recomp.stop();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
