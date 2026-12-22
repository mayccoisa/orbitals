'use strict';
// Mods na nuvem (docs/MODS-NUVEM-PLAN.md, fatia 2): dois aparelhos em pastas temporárias e um servidor em memória que
// cumpre o contrato de /api/device/mods. Com ORBITALS_MODS_SERVIDOR=http://127.0.0.1:porta, a ida e volta final também
// roda contra o servidor local da fatia 1, pelo hub-sync de verdade.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fsp = require('fs/promises');
const http = require('http');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { createModsManager } = require('../../main/fork/mods');
const { createModsCloud, parseManifest } = require('../../main/fork/mods-cloud');
const { createHubSyncManager, testHubFromEnv } = require('../../main/fork/hub-sync');
const { sha256, contentId, isSafeRelPath, isSafePathSet } = require('../../main/fork/util/mod-package');

const API = '/api/device/mods';
const KEY = 'hollowknightsilksong';
const TITLE = 'Hollow Knight: Silksong';

function fakeServer() {
  const games = new Map(); // jogo -> { manifesto, pecas: Map }
  const calls = [];
  let rev = 0;
  const reply = (status, obj) => ({ status, headers: {}, body: Buffer.from(obj === undefined ? '' : JSON.stringify(obj)) });
  const srv = {
    games, calls, before: null,
    puts: () => calls.filter(c => c.startsWith('PUT') && c.includes('/pecas/')).length,
    client: nome => async (url, { method = 'GET', body = null, maxBytes = 0 } = {}) => {
      calls.push(`${method} ${url}`);
      if (srv.before) { const r = await srv.before({ method, url, nome }); if (r) return r; }
      const [, jogo, , sha] = /^\/api\/device\/mods(?:\/([a-z0-9]+)(\/pecas\/([a-f0-9]{64}))?)?$/.exec(url);
      if (!jogo) return reply(200, { jogos: [], usados: 10, limiteTotal: 8, limiteJogo: 2 });
      const g = games.get(jogo) || { manifesto: null, pecas: new Map() };
      games.set(jogo, g);
      if (sha) {
        if (method === 'PUT') {
          if (!body || !body.length || sha256(body) !== sha) return reply(400, { erro: 'O pedaço chegou corrompido.' });
          const had = g.pecas.has(sha);
          g.pecas.set(sha, Buffer.from(body));
          return reply(had ? 200 : 201, { ok: true });
        }
        const data = g.pecas.get(sha);
        if (!data) return reply(404, { erro: 'Pedaço não encontrado.' });
        if (method === 'HEAD') return { status: 200, headers: {}, body: Buffer.alloc(0) };
        if (maxBytes && data.length > maxBytes) throw Object.assign(new Error('grande'), { code: 'RESPONSE_TOO_LARGE' });
        return { status: 200, headers: {}, body: data };
      }
      if (method === 'DELETE') { games.delete(jogo); return reply(200, { ok: true }); }
      if (method === 'GET') return g.manifesto ? reply(200, g.manifesto) : reply(404, { erro: 'nada' });
      const { revisaoBase, ...m } = JSON.parse(body.toString('utf8'));
      const cur = g.manifesto;
      if ((cur ? cur.revisao : '') !== revisaoBase) return reply(409, { erro: 'conflito', revisao: cur ? cur.revisao : '', aparelhoNome: cur ? cur.aparelhoNome : '', enviadoEm: cur ? cur.enviadoEm : '' });
      if (m.mods.some(x => x.pecas.some(p => !g.pecas.has(p.sha256) || g.pecas.get(p.sha256).length !== p.tamanho))) return reply(422, { erro: 'Faltam pedaços.' });
      assert.equal(new Set(m.mods.map(x => x.id)).size, m.mods.length, 'ids únicos');
      g.manifesto = { ...m, jogo, revisao: `rev-${++rev}`, enviadoEm: '2026-12-21T12:00:00.000Z', aparelhoId: nome, aparelhoNome: nome };
      return reply(200, { ok: true, revisao: g.manifesto.revisao });
    }
  };
  return srv;
}

async function write(root, files) {
  for (const [rel, data] of Object.entries(files)) {
    await fsp.mkdir(path.dirname(path.join(root, rel)), { recursive: true });
    await fsp.writeFile(path.join(root, rel), data);
  }
}
async function tree(root) {
  const out = {};
  for (const e of await fsp.readdir(root, { withFileTypes: true, recursive: true })) {
    if (e.isFile()) out[path.relative(root, path.join(e.parentPath, e.name)).replace(/\\/g, '/')] = (await fsp.readFile(path.join(e.parentPath, e.name))).toString('base64');
  }
  return out;
}

async function lab(t) {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'orb-mods-nuvem-'));
  t.after(() => fsp.rm(root, { recursive: true, force: true }));
  const server = fakeServer();
  const device = async (nome, gameId, opts = {}) => {
    const dir = path.join(root, nome);
    const gameDir = path.join(dir, 'jogo');
    const flags = { running: false, owner: true, gameDir, free: Infinity };
    await fsp.mkdir(gameDir, { recursive: true });
    const events = [];
    const mods = createModsManager({
      dataDir: path.join(dir, 'data'), getGameDir: async () => flags.gameDir, isGameRunning: () => flags.running, isOwner: async () => flags.owner
    });
    const cloud = createModsCloud({
      mods, request: opts.request || server.client(nome), getTitle: () => TITLE, emit: e => events.push(e),
      freeSpace: async () => flags.free, retryDelays: [1, 1], pieceBytes: 64 * 1024, ...opts.cloud
    });
    let n = 0;
    const add = async (name, files, enabled = true) => {
      const src = path.join(dir, 'fontes', `${name}-${++n}`);
      await write(src, files);
      const st = await mods.addMod({ gameId, mode: 'folder', sourcePath: src, name });
      const mod = st.mods.at(-1);
      if (enabled) await mods.toggleMod({ gameId, modId: mod.id, enabled: true });
      return mod.id;
    };
    const listed = async () => (await mods.getState(gameId)).mods.map(m => [m.name, m.enabled]);
    const staging = path.join(dir, 'data', 'mods-staging');
    return { nome, gameId, gameDir, flags, mods, cloud, events, add, listed, staging };
  };
  return { root, server, device };
}

const noise = n => crypto.randomBytes(n);

async function twoDevices(t) {
  const l = await lab(t);
  const pc = await l.device('PC', 'steam-1030300');
  const ally = await l.device('ROG Ally', 'xbox:TeamCherry');
  await write(pc.gameDir, { 'jogo.exe': 'exe', 'winhttp.dll': 'original-pc' });
  await write(ally.gameDir, { 'jogo.exe': 'exe', 'winhttp.dll': 'original-ally' });
  await pc.add('BepInEx', { 'winhttp.dll': 'doorstop', 'BepInEx/core/a.dll': noise(200000), 'BepInEx/core/vazio.txt': '' });
  await pc.add('Mapa', { 'BepInEx/plugins/Mapa/m.dll': 'mapa', 'BepInEx/config/mapa.cfg': 'zoom=1' });
  await pc.add('Desligado', { 'BepInEx/plugins/D/ção 日.dll': 'dd' }, false);
  return { ...l, pc, ally };
}

test('ida e volta: ids e pastas diferentes, mesmo conteúdo, ordem e ligado; o original volta ao desativar', async t => {
  const { pc, ally, server } = await twoDevices(t);
  const up = await pc.cloud.upload({ gameId: pc.gameId });
  assert.deepEqual([up.ok, up.mods, up.enviados], [true, 3, 3]);
  assert.ok(server.puts() > 3, 'o mod maior saiu em mais de um pedaço');

  const before = await ally.cloud.getState({ gameId: ally.gameId });
  assert.equal(before.nuvem.aparelhoNome, 'PC');
  assert.deepEqual([before.mudouNaNuvem, before.igual, before.nuvem.mods.length], [true, false, 3]);

  const down = await ally.cloud.download({ gameId: ally.gameId });
  assert.deepEqual([down.ok, down.baixados, down.jaNoAparelho], [true, 3, 0]);
  assert.deepEqual(await ally.listed(), [['BepInEx', true], ['Mapa', true], ['Desligado', false]]);
  assert.deepEqual(await tree(ally.gameDir), await tree(pc.gameDir), 'pastas dos jogos iguais byte a byte');

  const after = await ally.cloud.getState({ gameId: ally.gameId });
  assert.deepEqual([after.igual, after.mudouNaNuvem, after.nuvem.desteAparelho], [true, false, false]);
  assert.equal((await pc.cloud.getState({ gameId: pc.gameId })).nuvem.desteAparelho, true);

  for (const m of (await ally.mods.getState(ally.gameId)).mods) if (m.enabled) await ally.mods.toggleMod({ gameId: ally.gameId, modId: m.id, enabled: false });
  assert.deepEqual(await tree(ally.gameDir), { 'jogo.exe': Buffer.from('exe').toString('base64'), 'winhttp.dll': Buffer.from('original-ally').toString('base64') });

  assert.ok(ally.events.some(e => e.fase === 'baixando' && e.total > 0));
  assert.equal(ally.events.at(-1).fase, 'fim');
  assert.ok(ally.events.every(e => e.gameId === ally.gameId && e.feito <= e.total));
});

test('reenvio sem mudança não sobe nada; config editada depois do deploy sobe a versão nova', async t => {
  const { pc, ally, server } = await twoDevices(t);
  await pc.cloud.upload({ gameId: pc.gameId });
  await ally.cloud.download({ gameId: ally.gameId });
  let puts = server.calls.filter(c => c.startsWith('PUT')).length;
  assert.equal((await pc.cloud.upload({ gameId: pc.gameId })).semMudanca, true);
  assert.equal(server.calls.filter(c => c.startsWith('PUT')).length, puts);

  // no lugar (hardlink: o staging muda junto) e trocando o arquivo (o link se desfaz e só o jogo tem a versão nova)
  for (const [valor, trocar] of [['zoom=22', false], ['zoom=333', true]]) {
    const cfg = path.join(pc.gameDir, 'BepInEx/config/mapa.cfg');
    if (trocar) { await fsp.writeFile(`${cfg}.novo`, valor); await fsp.rename(`${cfg}.novo`, cfg); } else await fsp.writeFile(cfg, valor);
    puts = server.puts();
    const up = await pc.cloud.upload({ gameId: pc.gameId });
    assert.deepEqual([up.ok, up.enviados, server.puts() - puts], [true, 1, 1], 'só o mod da config sobe');
    const down = await ally.cloud.download({ gameId: ally.gameId });
    assert.deepEqual([down.baixados, down.jaNoAparelho, down.substituidos], [1, 2, 1]);
    assert.equal(await fsp.readFile(path.join(ally.gameDir, 'BepInEx/config/mapa.cfg'), 'utf8'), valor);
    assert.deepEqual(await ally.listed(), [['BepInEx', true], ['Mapa', true], ['Desligado', false]]);
  }
  assert.equal((await fsp.readdir(path.join(ally.staging, (await fsp.readdir(ally.staging))[0], 'mods'))).length, 3, 'a versão antiga saiu do staging');
});

test('mod só deste aparelho fica, depois dos da nuvem; mudar só ordem e ligado não baixa nada', async t => {
  const { pc, ally, server } = await twoDevices(t);
  await ally.add('Só do Ally', { 'BepInEx/plugins/S/s.dll': 's' });
  await ally.add('Mapa', { 'BepInEx/plugins/Outro/m.dll': 'outro mapa, posto à mão' }, false);
  await pc.cloud.upload({ gameId: pc.gameId });
  await ally.cloud.download({ gameId: ally.gameId });
  assert.deepEqual((await ally.listed()).map(m => m[0]), ['BepInEx', 'Mapa', 'Desligado', 'Só do Ally', 'Mapa']);
  assert.equal(await fsp.readFile(path.join(ally.gameDir, 'BepInEx/plugins/S/s.dll'), 'utf8'), 's');

  const list = (await pc.mods.getState(pc.gameId)).mods;
  await pc.mods.reorderMod({ gameId: pc.gameId, modId: list[2].id, direction: 'up' });
  await pc.mods.toggleMod({ gameId: pc.gameId, modId: list[1].id, enabled: false });
  const puts = server.puts();
  await pc.cloud.upload({ gameId: pc.gameId });
  assert.equal(server.puts(), puts);
  const down = await ally.cloud.download({ gameId: ally.gameId });
  assert.equal(down.baixados, 0);
  assert.deepEqual((await ally.listed()).slice(0, 3), [['BepInEx', true], ['Desligado', false], ['Mapa', false]]);
});

test('dois mods locais com o mesmo conteúdo viram um na nuvem', async t => {
  const { device, server } = await lab(t);
  const pc = await device('PC', 'a');
  await pc.add('Um', { 'x/a.txt': 'a', 'b.txt': 'b' }, false);
  await pc.add('Dois', { 'x/a.txt': 'a', 'b.txt': 'b' }, true);
  assert.equal((await pc.cloud.upload({ gameId: 'a' })).mods, 1);
  assert.deepEqual(server.games.get(KEY).manifesto.mods.map(m => [m.nome, m.ativo]), [['Dois', true]]);
  assert.equal((await pc.cloud.getState({ gameId: 'a' })).igual, true);
});

test('peça corrompida, peça ausente e queda no meio não mudam nada no aparelho', async t => {
  const { pc, ally, server } = await twoDevices(t);
  await ally.add('Local', { 'BepInEx/plugins/L/l.dll': 'l' });
  await pc.cloud.upload({ gameId: pc.gameId });
  const game = await tree(ally.gameDir);
  const { pecas } = server.games.get(KEY);
  const unchanged = async () => {
    assert.deepEqual(await tree(ally.gameDir), game);
    assert.deepEqual(await ally.listed(), [['Local', true]]);
    assert.equal((await fsp.readdir(path.join(ally.staging, (await fsp.readdir(ally.staging))[0], 'mods'))).length, 1, 'sem sobra temporária');
  };
  const last = [...pecas.keys()].at(-1);
  const good = pecas.get(last);
  const bad = Buffer.from(good);
  bad[bad.length >> 1] ^= 1;
  pecas.set(last, bad);
  await assert.rejects(ally.cloud.download({ gameId: ally.gameId }), /corrompida/);
  await unchanged();
  pecas.delete(last);
  await assert.rejects(ally.cloud.download({ gameId: ally.gameId }), /Envie de novo pelo outro aparelho/);
  await unchanged();
  pecas.set(last, good);

  let n = 0;
  server.before = ({ url }) => { if (url.includes('/pecas/') && ++n > 2) throw Object.assign(new Error('caiu'), { code: 'ECONNRESET' }); };
  await assert.rejects(ally.cloud.download({ gameId: ally.gameId }), /Sem conexão/);
  await unchanged();

  // uma queda só (rede e 5xx) se resolve com a repetição
  n = 0;
  server.before = ({ url }) => {
    if (!url.includes('/pecas/')) return null;
    n += 1;
    if (n === 1) throw Object.assign(new Error('caiu'), { code: 'ECONNRESET' });
    return n === 2 ? { status: 502, headers: {}, body: Buffer.alloc(0) } : null;
  };
  assert.equal((await ally.cloud.download({ gameId: ally.gameId })).ok, true);
});

test('falha ao aplicar volta o jogo e os mods ao estado anterior, com os originais no lugar', async t => {
  const { pc, ally } = await twoDevices(t);
  await ally.add('Local', { 'winhttp.dll': 'do mod local', 'z/l.dll': 'l' });
  await pc.cloud.upload({ gameId: pc.gameId });
  // uma pasta no lugar de um arquivo do mod: o deploy não pode continuar
  await fsp.mkdir(path.join(ally.gameDir, 'BepInEx/plugins/Mapa/m.dll'), { recursive: true });
  const game = await tree(ally.gameDir);
  await assert.rejects(ally.cloud.download({ gameId: ally.gameId }), /conflito com pasta/);
  assert.deepEqual(await tree(ally.gameDir), game);
  assert.deepEqual(await ally.listed(), [['Local', true]]);

  // falha depois de os arquivos já estarem sendo trocados
  await fsp.rm(path.join(ally.gameDir, 'BepInEx'), { recursive: true });
  const link = fsp.link;
  let links = 0;
  fsp.link = async (...a) => { if (++links === 3) throw Object.assign(new Error('disco sumiu'), { code: 'EIO' }); return link(...a); };
  try { await assert.rejects(ally.cloud.download({ gameId: ally.gameId }), /disco sumiu/); } finally { fsp.link = link; }
  assert.deepEqual(await tree(ally.gameDir), game);
  const local = (await ally.mods.getState(ally.gameId)).mods[0];
  await ally.mods.toggleMod({ gameId: ally.gameId, modId: local.id, enabled: false });
  assert.equal(await fsp.readFile(path.join(ally.gameDir, 'winhttp.dll'), 'utf8'), 'original-ally');
});

test('manifesto hostil é recusado inteiro', () => {
  const make = (caminhos, extra = {}, top = {}) => {
    const arquivos = caminhos.map(caminho => ({ caminho, tamanho: 1, sha256: sha256('x') }));
    return { versao: 1, revisao: 'r', mods: [{ id: contentId(arquivos), nome: 'M', ativo: true, ordem: 1, bytes: 1, arquivos, pecas: [{ sha256: sha256('p'), tamanho: 5 }], ...extra }], ...top };
  };
  assert.equal(parseManifest(make(['BepInEx/a.dll', '.doorstop_version'])).mods.length, 1);
  for (const c of ['../a', 'a/../../b', '/a', 'C:/a', 'a:b', 'a\\b', '..\\a', 'a//b', './a', 'a/.', 'NUL', 'x/con.txt', 'com1', 'a.', 'a ', 'a/.. ', 'a\u0000', 'a*', '', 'x'.repeat(1100), 7, null]) {
    assert.throws(() => parseManifest(make([c])), /inválida/, String(c));
    assert.equal(isSafeRelPath(c), false, String(c));
  }
  assert.throws(() => parseManifest(make(['a/B.dll', 'A/b.dll'])), /inválida/);
  assert.equal(isSafePathSet(['a', 'a/b']), false);
  for (const bad of [
    make(['a'], { id: sha256('outro') }), make(['a'], { pecas: [] }), make(['a'], { pecas: [{ sha256: sha256('p'), tamanho: 200 * 1024 * 1024 }] }),
    make(['a'], { arquivos: [{ caminho: 'a', tamanho: -1, sha256: sha256('x') }] }), make(Array.from({ length: 15001 }, (_, i) => `f${i}`)),
    make(['a'], {}, { revisao: '' }), make(['a'], {}, { mods: {} }), null, []
  ]) assert.throws(() => parseManifest(bad), /inválida/);
  const m = make(['a']);
  assert.throws(() => parseManifest({ ...m, mods: [m.mods[0], m.mods[0]] }), /inválida/);
  const huge = [{ caminho: 'a', tamanho: 9 * 1024 ** 3, sha256: sha256('x') }];
  assert.throws(() => parseManifest(make(['a'], { id: contentId(huge), arquivos: huge })), /inválida/);
  assert.throws(() => parseManifest({ versao: 2 }), /mais nova/);
});

test('bomba de descompressão para no tamanho declarado', async t => {
  const { ally, server } = await twoDevices(t);
  const pack = zlib.gzipSync(Buffer.alloc(80 * 1024 * 1024));
  const arquivos = [{ caminho: 'a.bin', tamanho: 10, sha256: sha256(Buffer.alloc(10)) }];
  server.games.set(KEY, {
    pecas: new Map([[sha256(pack), pack]]),
    manifesto: { versao: 1, revisao: 'x', mods: [{ id: contentId(arquivos), nome: 'Bomba', ativo: true, ordem: 1, bytes: 10, arquivos, pecas: [{ sha256: sha256(pack), tamanho: pack.length }] }] }
  });
  const game = await tree(ally.gameDir);
  await assert.rejects(ally.cloud.download({ gameId: ally.gameId }), /mais conteúdo/);
  assert.deepEqual(await tree(ally.gameDir), game);
  assert.deepEqual(await ally.listed(), []);
});

test('conflito: outro aparelho enviou depois; force usa a revisão recebida', async t => {
  const { pc, ally } = await twoDevices(t);
  await pc.cloud.upload({ gameId: pc.gameId });
  await ally.add('Do Ally', { 'x/a.txt': 'ally', 'y.txt': 'y' });
  const c1 = await ally.cloud.upload({ gameId: ally.gameId });
  assert.equal(c1.ok, false);
  assert.deepEqual([c1.conflict.aparelhoNome, c1.conflict.revisao, c1.conflict.removidoDaNuvem], ['PC', 'rev-1', false]);
  assert.ok(c1.conflict.enviadoEm);
  assert.equal((await ally.cloud.upload({ gameId: ally.gameId, force: true, revisao: 'velha' })).ok, false, 'force com revisão velha volta a perguntar');
  assert.equal((await ally.cloud.upload({ gameId: ally.gameId, force: true, revisao: c1.conflict.revisao })).revisao, 'rev-2');
  assert.equal((await pc.cloud.upload({ gameId: pc.gameId })).conflict.aparelhoNome, 'ROG Ally');

  // saiu da nuvem: também pergunta, e o force manda a base vazia
  assert.deepEqual(await pc.cloud.remove({ gameId: pc.gameId }), { ok: true });
  assert.equal((await pc.cloud.getState({ gameId: pc.gameId })).nuvem, null);
  const c2 = await ally.cloud.upload({ gameId: ally.gameId });
  assert.deepEqual([c2.conflict.revisao, c2.conflict.removidoDaNuvem], ['', true]);
  assert.equal((await ally.cloud.upload({ gameId: ally.gameId, force: true, revisao: '' })).ok, true);
});

test('409 do servidor no fim do envio, peça sumida (422) e resposta perdida', async t => {
  const { pc, server } = await twoDevices(t);
  const isPutManifest = ({ method, url }) => method === 'PUT' && !url.includes('/pecas/');
  let once = true;
  server.before = c => (isPutManifest(c) && once ? (once = false, { status: 409, headers: {}, body: Buffer.from('{"revisao":"z","aparelhoNome":"Outro","enviadoEm":"2026"}') }) : null);
  assert.deepEqual((await pc.cloud.upload({ gameId: pc.gameId })).conflict, { aparelhoNome: 'Outro', enviadoEm: '2026', revisao: 'z', removidoDaNuvem: false });

  // o servidor gravou e a resposta se perdeu: a repetição dá 409 com o próprio envio, que conta como feito
  const real = server.client('PC');
  once = true;
  server.before = async c => {
    if (!isPutManifest(c) || !once) return null;
    once = false;
    server.lost = true;
    return null;
  };
  const cloud = createModsCloud({
    mods: pc.mods, getTitle: () => TITLE, retryDelays: [1], pieceBytes: 65536,
    request: async (u, o) => { const r = await real(u, o); if (server.lost) { server.lost = false; throw Object.assign(new Error('x'), { code: 'ECONNRESET' }); } return r; }
  });
  assert.equal((await cloud.upload({ gameId: pc.gameId })).ok, true);

  server.before = null;
  server.games.get(KEY).pecas.clear();
  await pc.add('Novo', { 'n/n.txt': 'n', 'm.txt': 'm' });
  const up = await pc.cloud.upload({ gameId: pc.gameId });
  assert.deepEqual([up.ok, up.enviados], [true, 4], 'peça reaproveitada que sumiu é reenviada');
});

test('travas: sem pasta do jogo, jogo rodando, conta que não é p1, disco cheio, uma operação por vez, cancelar', async t => {
  const { pc, ally, server } = await twoDevices(t);
  await pc.cloud.upload({ gameId: pc.gameId });
  const id = { gameId: ally.gameId };

  server.calls.length = 0;
  ally.flags.gameDir = '';
  assert.deepEqual(await ally.cloud.download(id), { ok: false, needsGameDir: true });
  assert.equal(server.calls.length, 0, 'nada foi pedido à nuvem');
  ally.flags.gameDir = ally.gameDir;

  ally.flags.free = 1000;
  await assert.rejects(ally.cloud.download(id), /Falta espaço no disco/);
  assert.ok(!server.calls.some(c => c.includes('/pecas/')));
  ally.flags.free = Infinity;

  for (const [flag, value, msg] of [['running', true, /Feche o jogo/], ['owner', false, /conta principal/]]) {
    const old = ally.flags[flag];
    ally.flags[flag] = value;
    for (const fn of ['upload', 'download', 'remove']) await assert.rejects(ally.cloud[fn](id), msg);
    ally.flags[flag] = old;
  }

  // o jogo abriu no meio do download: nada é aplicado
  server.before = ({ url }) => { if (url.includes('/pecas/')) ally.flags.running = true; };
  await assert.rejects(ally.cloud.download(id), /Feche o jogo/);
  assert.deepEqual(await ally.listed(), []);
  ally.flags.running = false;

  let second = null;
  server.before = ({ url }) => {
    if (!url.includes('/pecas/') || second) return;
    second = ally.cloud.upload(id).catch(e => e.message);
    assert.deepEqual(ally.cloud.cancel(id), { ok: true });
  };
  assert.deepEqual(await ally.cloud.download(id), { ok: false, canceled: true });
  assert.match(await second, /em andamento/);
  assert.deepEqual(await ally.listed(), []);
  assert.deepEqual(ally.cloud.cancel(id), { ok: false });
  server.before = null;
  assert.equal((await ally.cloud.download(id)).ok, true);
});

test('erros da nuvem dizem o que fazer', async t => {
  const { pc, server } = await twoDevices(t);
  for (const [status, erro, re] of [[401, '', /Entre de novo/], [402, '', /plano/], [403, '', /conta liberada/], [413, 'A nuvem de mods está cheia.', /está cheia/], [500, '', /alguns minutos/]]) {
    server.before = () => ({ status, headers: {}, body: Buffer.from(JSON.stringify({ erro })) });
    await assert.rejects(pc.cloud.upload({ gameId: pc.gameId }), re);
    const st = await pc.cloud.getState({ gameId: pc.gameId });
    assert.match(st.erro.mensagem, re);
  }
});

// --- hub-sync: a porta de saída ---

test('ORBITALS_TEST_HUB só vale com ORBITALS_DATA_DIR e só para 127.0.0.1', () => {
  const ok = { ORBITALS_DATA_DIR: 'x', ORBITALS_TEST_HUB: 'http://127.0.0.1:8799' };
  assert.deepEqual(testHubFromEnv({ ...ok, ORBITALS_TEST_HUB_KEY: 'k' }), { url: 'http://127.0.0.1:8799', key: 'k' });
  assert.equal(testHubFromEnv({ ORBITALS_TEST_HUB: ok.ORBITALS_TEST_HUB }), null);
  for (const u of ['https://127.0.0.1:1', 'http://localhost:1', 'http://127.0.0.1', 'http://127.0.0.1:1/x', 'http://127.0.0.1:1@evil.com', 'http://127.0.0.10:80', 'http://127.0.0.1:99999']) {
    assert.equal(testHubFromEnv({ ...ok, ORBITALS_TEST_HUB: u }), null, u);
  }
});

test('modo de teste nunca lê nem envia a chave real; offline continua sem sair nada', async t => {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'orb-hub-'));
  const seen = [];
  const srv = http.createServer((req, res) => { seen.push(JSON.stringify([req.url, req.headers])); req.resume(); res.end('{}'); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  t.after(async () => { srv.close(); await fsp.rm(dataDir, { recursive: true, force: true }); });
  const cfg = path.join(dataDir, 'hub-config.json');
  const original = JSON.stringify({ hubKey: 'CHAVE-REAL', hubUrl: 'https://real.example' });
  await fsp.writeFile(cfg, original);
  const testHub = { url: `http://127.0.0.1:${srv.address().port}`, key: 'chave-de-teste' };
  const hub = createHubSyncManager({ dataDir, autoImportPlaynite: false, testHub });
  hub.saveConfig({ hubKey: 'CHAVE-REAL', hubUrl: 'https://real.example' });
  assert.equal((await hub.modsRequest(API)).status, 200);
  await hub.notasExchange([]);
  await assert.rejects(hub.startEmailLogin({ email: 'a@b.co', password: 'x' }), e => !!e);
  assert.ok(seen.length >= 2 && seen.every(s => s.includes('chave-de-teste') && !s.includes('CHAVE-REAL')), seen.join());
  assert.equal(await fsp.readFile(cfg, 'utf8'), original);
  assert.ok(!(await fsp.readFile(path.join(dataDir, 'hub-config.teste.json'), 'utf8')).includes('CHAVE-REAL'));
  await assert.rejects(hub.modsRequest('/api/device/push'), /inválida/);

  // mod vira código dentro do jogo: outro servidor não entrega, mesmo com chave
  const outro = createHubSyncManager({ dataDir: await fsp.mkdtemp(path.join(os.tmpdir(), 'hub-outro-')), autoImportPlaynite: false });
  outro.saveConfig({ hubUrl: 'https://outro.example', hubKey: 'k' });
  await assert.rejects(outro.modsRequest(API), /servidor oficial/);

  const off = createHubSyncManager({ dataDir, autoImportPlaynite: false, offline: true });
  await assert.rejects(off.modsRequest(API), /Ambiente de teste/);
  assert.ok(!JSON.stringify(off.getState()).includes('CHAVE-REAL'));
});

test('resposta binária inteira e teto de tamanho', async t => {
  const data = noise(300000);
  const srv = http.createServer((req, res) => { req.resume(); res.end(data); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'orb-hub-'));
  t.after(async () => { srv.close(); await fsp.rm(dataDir, { recursive: true, force: true }); });
  const hub = createHubSyncManager({ dataDir, autoImportPlaynite: false, testHub: { url: `http://127.0.0.1:${srv.address().port}`, key: 'k' } });
  assert.ok((await hub.modsRequest(API)).body.equals(data));
  await assert.rejects(hub.modsRequest(API, { maxBytes: 1000 }), { code: 'RESPONSE_TOO_LARGE' });
});

test('ida e volta contra o servidor local da fatia 1', { skip: !process.env.ORBITALS_MODS_SERVIDOR && 'sem ORBITALS_MODS_SERVIDOR' }, async t => {
  const { device, root } = await lab(t);
  const via = (nome, key) => {
    const testHub = testHubFromEnv({ ORBITALS_DATA_DIR: root, ORBITALS_TEST_HUB: process.env.ORBITALS_MODS_SERVIDOR, ORBITALS_TEST_HUB_KEY: key });
    const hub = createHubSyncManager({ dataDir: path.join(root, `hub-${nome}`), autoImportPlaynite: false, testHub });
    return { request: (u, o) => hub.modsRequest(u, o), cloud: { pieceBytes: undefined } };
  };
  const pc = await device('PC', 'steam-1', via('pc', 'pnh_teste_local_pc_0000000000000000'));
  const ally = await device('Ally', 'xbox-9', via('ally', 'pnh_teste_local_ally_00000000000000'));
  await write(ally.gameDir, { 'winhttp.dll': 'original' });
  await pc.add('Grande', { 'winhttp.dll': 'd', 'BepInEx/big.bin': noise(40 * 1024 * 1024) });
  await pc.add('Vazio', { 'BepInEx/plugins/v/v.txt': '', 'BepInEx/plugins/v/ação.txt': '' });
  await pc.cloud.remove({ gameId: pc.gameId });
  const up = await pc.cloud.upload({ gameId: pc.gameId });
  assert.equal(up.ok, true);
  const down = await ally.cloud.download({ gameId: ally.gameId });
  assert.deepEqual([down.baixados, down.revisao], [2, up.revisao]);
  assert.deepEqual(await tree(ally.gameDir), await tree(pc.gameDir));
  assert.equal((await pc.cloud.upload({ gameId: pc.gameId })).semMudanca, true);
  await ally.add('Extra', { 'e/e.txt': 'e', 'f.txt': 'f' });
  assert.equal((await ally.cloud.upload({ gameId: ally.gameId })).ok, true);
  const c = await pc.cloud.upload({ gameId: pc.gameId });
  assert.equal(c.semMudanca || c.ok, false);
  const forced = await pc.cloud.upload({ gameId: pc.gameId, force: true, revisao: c.conflict.revisao });
  assert.equal(forced.ok, true);
  await pc.cloud.remove({ gameId: pc.gameId });
  assert.equal((await ally.cloud.upload({ gameId: ally.gameId })).conflict.removidoDaNuvem, true);
  assert.equal((await ally.cloud.upload({ gameId: ally.gameId, force: true, revisao: '' })).ok, true);
  const st = await ally.cloud.getState({ gameId: ally.gameId });
  assert.deepEqual([st.igual, st.nuvem.desteAparelho, st.espaco.limiteJogo], [true, true, 2 * 1024 ** 3]);
  await ally.cloud.remove({ gameId: ally.gameId });
});
