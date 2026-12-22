'use strict';
const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { createAutoArt, createSteamGate, pickCandidates } = require('../../main/fork/auto-art');
const { isImageBuf } = require('../../main/imgcheck');

function png(w, h) {
  const head = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(head, 0);
  head.writeUInt32BE(13, 8); head.write('IHDR', 12, 'latin1'); head.writeUInt32BE(w, 16); head.writeUInt32BE(h, 20);
  return Buffer.concat([head, Buffer.alloc(4096, 1)]);
}
const PNG = png(600, 900);
const HTML = Buffer.from('<html>' + 'x'.repeat(4096) + '</html>');
const URL1 = 'https://cdn2.steamgriddb.com/grid/abc.png';

function res(buf, status = 200) {
  return { ok: status >= 200 && status < 300, status, headers: { get: () => String(buf.length) }, arrayBuffer: async () => buf };
}
function fakeSg({ id = 42, list = [{ url: URL1 }], err = null } = {}) {
  const calls = { gameId: [], grids: [] };
  return {
    calls,
    enabled: () => true,
    gameId: async (g) => { calls.gameId.push(g); if (err) throw err; return id; },
    grids: async (gid, appid) => { calls.grids.push([gid, appid]); if (err) throw err; return list; }
  };
}
const shelf = games => [{ id: 'local', kind: 'steam', games }];
const game = (id, extra = {}) => ({ id, title: 'Jogo ' + id, source: 'local', art: {}, ...extra });

describe('auto-art: quais jogos entram (pickCandidates)', () => {
  it('só jogos de PC sem capa, das fontes de loja; nunca adicionados à mão nem Quiver', () => {
    const shelves = [
      { id: 'pc', kind: 'steam', games: [
        { id: 'steam-10', title: 'A', appid: '10', art: {} },
        { id: 'steam-11', title: 'B', appid: '11', art: { front: 'bsfile://x' } },
        { id: 'epic-1', title: 'C', source: 'epic', art: {} }
      ] },
      { id: 'custom', kind: 'steam', games: [{ id: 'custom-1', title: 'Quarantine', source: 'custom', art: {} }, { id: 'q-1', title: 'Q', source: 'quiver', art: {} }] },
      { id: 'gc', kind: 'console', games: [{ id: 'gc-1', title: 'Pikmin', art: {} }] }
    ];
    const c = pickCandidates(shelves, {}, Date.now());
    assert.deepEqual(c.map(x => x.id), ['steam-10', 'epic-1']);
    assert.equal(c[0].appid, '10');
    assert.equal(c[1].appid, '');
  });
  it('"não achou" recente fica de fora; depois de 7 dias volta; capa já baixada nunca volta', () => {
    const now = Date.now();
    const items = { a: { miss: now - 864e5 }, b: { miss: now - 8 * 864e5 }, c: { f: 'x.png' } };
    const c = pickCandidates(shelf([game('a'), game('b'), game('c')]), items, now);
    assert.deepEqual(c.map(x => x.id), ['b']);
  });
  it('entradas inválidas não quebram', () => {
    assert.deepEqual(pickCandidates(null, {}, 0), []);
    assert.deepEqual(pickCandidates([null, { kind: 'steam', games: [null, {}, { id: 'x', source: 'local', art: {}, title: '' }] }], {}, 0), []);
  });
});

describe('auto-art: rodada (runOnce)', () => {
  let dir;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'autoart-')); });
  afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });
  const make = (o = {}) => createAutoArt({ dataDir: dir, isImageBuf, match: () => null, pausePollMs: 10, firstDelayMs: 0, delayMs: 5, ...o });

  it('baixa a capa, responde da memória e o índice sobrevive a reiniciar', async () => {
    const sg = fakeSg();
    const a = make({ steamgrid: sg, fetch: async () => res(PNG) });
    const r = await a.runOnce(shelf([game('g1')]));
    assert.equal(r.got, 1);
    const f = a.coverFor('g1');
    assert.ok(f && f.startsWith(path.join(dir, 'pc-auto-art')));
    assert.ok(fs.readFileSync(f).equals(PNG));
    assert.equal(sg.calls.gameId[0].title, 'Jogo g1');
    await a.stop();
    const b = make({ steamgrid: sg, fetch: async () => res(PNG) });
    assert.equal(b.coverFor('g1'), null, 'antes de carregar não responde');
    await b.load();
    assert.equal(b.coverFor('g1'), f);
  });

  it('jogo da Steam é buscado pelo appid, sem busca por nome', async () => {
    const sg = fakeSg();
    const a = make({ steamgrid: sg, fetch: async () => res(PNG) });
    await a.runOnce([{ kind: 'steam', games: [{ id: 'steam-5', title: 'X', appid: '5', art: {} }] }]);
    assert.deepEqual(sg.calls.grids, [[0, '5']]);
    assert.equal(sg.calls.gameId.length, 0);
  });

  it('sem correspondência por nome: marca "não achou" e não baixa nada', async () => {
    let fetched = 0;
    const a = make({ steamgrid: fakeSg({ id: 0 }), fetch: async () => { fetched++; return res(PNG); } });
    const r = await a.runOnce(shelf([game('g1')]));
    assert.deepEqual([r.got, r.missed], [0, 1]);
    assert.equal(fetched, 0);
    assert.equal(a.coverFor('g1'), null);
    const r2 = await a.runOnce(shelf([game('g1')]));
    assert.equal(r2.missed, 0, 'não pergunta de novo dentro de 7 dias');
  });

  it('página que não é imagem nunca vira capa', async () => {
    const a = make({ steamgrid: fakeSg(), fetch: async () => res(HTML) });
    const r = await a.runOnce(shelf([game('g1')]));
    assert.deepEqual([r.got, r.missed], [0, 1]);
    assert.equal(fs.readdirSync(path.join(dir)).includes('pc-auto-art') ? fs.readdirSync(path.join(dir, 'pc-auto-art')).filter(n => !n.startsWith('index')).length : 0, 0);
  });

  it('endereço fora do SteamGridDB é recusado sem ser baixado', async () => {
    let fetched = 0;
    const a = make({ steamgrid: fakeSg({ list: [{ url: 'https://evil.example.com/a.png' }, { url: 'http://cdn2.steamgriddb.com/a.png' }] }), fetch: async () => { fetched++; return res(PNG); } });
    const r = await a.runOnce(shelf([game('g1')]));
    assert.equal(fetched, 0);
    assert.equal(r.got, 0);
  });

  it('redirect para fora do SteamGridDB é recusado', async () => {
    const a = make({ steamgrid: fakeSg(), fetch: async () => ({ ...res(PNG), url: 'https://evil.example.com/x.png' }) });
    const r = await a.runOnce(shelf([game('g1')]));
    assert.deepEqual([r.got, r.missed], [0, 1]);
  });

  it('dimensões reais gigantes são recusadas (mesmo que a API declare outras)', async () => {
    const a = make({ steamgrid: fakeSg(), fetch: async () => res(png(30000, 30000)) });
    assert.equal((await a.runOnce(shelf([game('g1')]))).got, 0);
  });

  it('corpo sem Content-Length é lido em pedaços e cortado acima de 8 MB', async () => {
    let pulled = 0;
    const body = { getReader: () => ({ read: async () => { pulled++; return pulled > 20 ? { done: true } : { done: false, value: new Uint8Array(1024 * 1024) }; }, cancel: async () => {} }) };
    const a = make({ steamgrid: fakeSg(), fetch: async () => ({ ok: true, status: 200, headers: { get: () => null }, body }) });
    assert.equal((await a.runOnce(shelf([game('g1')]))).got, 0);
    assert.ok(pulled <= 10, 'parou logo depois do teto, leu ' + pulled + ' MB');
  });

  it('limite de taxa ou rede fora: para a rodada sem marcar nada', async () => {
    const err = Object.assign(new Error('slow down'), { code: 'rate' });
    const a = make({ steamgrid: fakeSg({ err }), fetch: async () => res(PNG) });
    const r = await a.runOnce(shelf([game('g1'), game('g2'), game('g3')]));
    assert.equal(r.aborted, 'rate');
    assert.deepEqual(Object.keys(a._t.items()), []);
    let n = 0;
    const b = make({ steamgrid: fakeSg(), fetch: async () => { n++; throw new Error('offline'); } });
    const r2 = await b.runOnce(shelf([game('g1')]));
    assert.equal(r2.aborted, 'net');
    assert.equal(n, 2, 'uma retentativa');
    assert.deepEqual(Object.keys(b._t.items()), []);
  });

  it('5xx duas vezes conta como rede fora; 404 vai para a próxima imagem', async () => {
    const seq = [res(PNG, 404), res(PNG)];
    const a = make({ steamgrid: fakeSg({ list: [{ url: URL1 }, { url: URL1.replace('abc', 'def') }] }), fetch: async () => seq.shift() });
    assert.equal((await a.runOnce(shelf([game('g1')]))).got, 1);
    const b = make({ steamgrid: fakeSg(), fetch: async () => res(PNG, 503) });
    assert.equal((await b.runOnce(shelf([game('g2')]))).aborted, 'net');
  });

  it('desligado nas configurações ou sem chave: não faz nada', async () => {
    let asked = 0;
    const sg = { ...fakeSg(), gameId: async () => { asked++; return 1; } };
    await make({ steamgrid: sg, fetch: async () => res(PNG), autoEnabled: () => false }).runOnce(shelf([game('g1')]));
    await make({ steamgrid: { ...sg, enabled: () => false }, fetch: async () => res(PNG) }).runOnce(shelf([game('g1')]));
    assert.equal(asked, 0);
  });

  it('com jogo aberto, espera; ao fechar, continua', async () => {
    let running = true;
    const a = make({ steamgrid: fakeSg(), fetch: async () => res(PNG), isGameRunning: () => running });
    const p = a.runOnce(shelf([game('g1')]));
    await new Promise(r => setTimeout(r, 60));
    assert.equal(a.coverFor('g1'), null);
    running = false;
    assert.equal((await p).got, 1);
  });

  it('no máximo 60 jogos por rodada (biblioteca grande)', async () => {
    const sg = fakeSg({ id: 0 });
    const a = make({ steamgrid: sg, fetch: async () => res(PNG) });
    const games = Array.from({ length: 300 }, (_, i) => game('g' + i));
    const t0 = Date.now();
    const r = await a.runOnce(shelf(games));
    assert.equal(r.missed, 60);
    assert.ok(Date.now() - t0 < 2000);
  });

  it('índice corrompido ou com nome de arquivo suspeito vira vazio, sem exceção', async () => {
    const d = path.join(dir, 'pc-auto-art');
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, 'index.json'), '{ quebrado');
    const a = make({ steamgrid: fakeSg(), fetch: async () => res(PNG) });
    await a.load();
    assert.deepEqual(Object.keys(a._t.items()), []);
    fs.writeFileSync(path.join(d, 'index.json'), JSON.stringify({ v: 1, items: {
      a: { f: '../../evil.png' }, b: { f: 'aaaaaaaaaaaaaaaaaaaaaaaa.png' }, c: { miss: 'x' } } }));
    const b = make({ steamgrid: fakeSg(), fetch: async () => res(PNG) });
    await b.load();
    assert.deepEqual(Object.keys(b._t.items()), [], 'b: arquivo não existe no disco');
  });

  it('schedule junta várias montagens da biblioteca numa rodada só', async () => {
    const sg = fakeSg({ id: 0 });
    const a = make({ steamgrid: sg, fetch: async () => res(PNG) });
    a.schedule(shelf([game('g1')])); a.schedule(shelf([game('g1')])); a.schedule(shelf([game('g1'), game('g2')]));
    await new Promise(r => setTimeout(r, 80));
    assert.equal(sg.calls.gameId.length, 2);
    await a.stop();
  });
});

describe('auto-art: a Steam vem antes (createSteamGate)', () => {
  let dir;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'autoart-gate-')); });
  afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });

  it('só deixa passar o que a Steam já deu por perdido', async () => {
    fs.mkdirSync(path.join(dir, 'steam-art'));
    fs.writeFileSync(path.join(dir, 'steam-art', '10.missing'), '');
    fs.writeFileSync(path.join(dir, 'steam-art', '77.missing'), '');
    fs.writeFileSync(path.join(dir, 'pc-steam.json'), JSON.stringify({
      'sem steam': { id: 0, at: 1 },          // a Steam não tem o jogo
      'casou com cdn': { id: 55, at: 1 },     // casou, e o CDN tem capa: a Steam cuida
      'casou sem cdn': { id: 77, at: 1 },     // casou, mas o CDN não tem capa
      'jogo limpo': { id: 0, at: 1 }          // achado pelo título limpo
    }));
    const gate = createSteamGate({ dataDir: dir, cleanTitle: t => t.replace(/-FitGirl$/, '').trim() });
    const ok = await gate([
      { id: 's10', appid: '10', title: 'A' }, { id: 's11', appid: '11', title: 'B' },
      { id: 'l1', appid: '', title: 'Sem Steam' }, { id: 'l2', appid: '', title: 'Casou com CDN' },
      { id: 'l3', appid: '', title: 'Casou sem CDN' }, { id: 'l4', appid: '', title: 'Nunca perguntado' },
      { id: 'l5', appid: '', title: 'Jogo Limpo -FitGirl' }
    ]);
    assert.deepEqual(ok.map(c => c.id), ['s10', 'l1', 'l3', 'l5']);
  });

  it('sem nenhum arquivo da Steam, ninguém passa (ela ainda não rodou)', async () => {
    const gate = createSteamGate({ dataDir: dir });
    assert.deepEqual(await gate([{ id: 'x', appid: '1', title: 'X' }, { id: 'y', appid: '', title: 'Y' }]), []);
  });
});

describe('auto-art: correções da revisão', () => {
  let dir;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'autoart-rev-')); });
  afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });
  const make = (o = {}) => createAutoArt({ dataDir: dir, isImageBuf, match: () => null, pausePollMs: 10, delayMs: 5, ...o });

  it('a rodada respeita o filtro da Steam', async () => {
    const sg = fakeSg();
    const a = make({ steamgrid: sg, fetch: async () => res(PNG), steamGate: async l => l.filter(c => c.id === 'g2') });
    const r = await a.runOnce(shelf([game('g1'), game('g2')]));
    assert.equal(r.got, 1);
    assert.equal(a.coverFor('g1'), null);
    assert.ok(a.coverFor('g2'));
  });

  it('índice que carrega depois da estante pede para remontar', async () => {
    const first = make({ steamgrid: fakeSg(), fetch: async () => res(PNG) });
    await first.runOnce(shelf([game('g1')]));
    await first.stop();
    let refreshed = 0;
    const b = make({ steamgrid: fakeSg(), fetch: async () => res(PNG), onLoaded: () => { refreshed++; } });
    b.schedule(shelf([game('g1')])); // a estante chega antes do índice
    await b.load();
    assert.equal(refreshed, 1);
    await b.stop();
  });

  it('jogo que abre no meio de um item segura o download', async () => {
    let running = false, fetched = 0;
    const sg = { ...fakeSg(), gameId: async () => { running = true; return 42; } };
    const a = make({ steamgrid: sg, fetch: async () => { fetched++; return res(PNG); }, isGameRunning: () => running });
    const p = a.runOnce(shelf([game('g1')]));
    await new Promise(r => setTimeout(r, 60));
    assert.equal(fetched, 0, 'nada baixado com o jogo aberto');
    running = false;
    assert.equal((await p).got, 1);
  });

  it('capa nova vai para o índice no disco sem esperar', async () => {
    const a = make({ steamgrid: fakeSg(), fetch: async () => res(PNG) });
    await a.runOnce(shelf([game('g1')]));
    // "sem esperar" = antes do adiamento normal da gravação; com o PC ocupado, 50 ms fixos não bastavam (22/12/2026)
    for (let i = 0; i < 60 && !fs.existsSync(path.join(dir, 'pc-auto-art', 'index.json')); i++) await new Promise(r => setTimeout(r, 10));
    const idx = JSON.parse(fs.readFileSync(path.join(dir, 'pc-auto-art', 'index.json'), 'utf8'));
    assert.ok(idx.items.g1 && idx.items.g1.f);
  });

  it('schedule não adia a rodada a cada remontagem', async () => {
    const sg = fakeSg({ id: 0 });
    // Folga de 80 ms para os dois lados: com a CPU ocupada o timer escorrega, e margens de 5 a 20 ms falhavam.
    const a = make({ steamgrid: sg, fetch: async () => res(PNG), delayMs: 200 });
    const t0 = Date.now();
    a.schedule(shelf([game('g1')]));
    await new Promise(r => setTimeout(r, 100));
    a.schedule(shelf([game('g1')]));
    while (!sg.calls.gameId.length && Date.now() - t0 < 2000) await new Promise(r => setTimeout(r, 5));
    const passou = Date.now() - t0;
    assert.equal(sg.calls.gameId.length, 1, 'a rodada aconteceu uma vez');
    assert.ok(passou < 280, `rodou ${passou} ms depois da 1ª montagem; adiada pela 2ª seria perto de 300 ms`);
    await a.stop();
  });

  it('busca fundo automático quando a Steam falha e nunca sobrescreve fundo manual', async () => {
    fs.mkdirSync(path.join(dir, 'steam-art'));
    fs.writeFileSync(path.join(dir, 'steam-art', '10.missing'), '');
    fs.writeFileSync(path.join(dir, 'steam-art', '10_hero.missing'), '');
    fs.writeFileSync(path.join(dir, 'steam-art', '20.missing'), '');
    fs.writeFileSync(path.join(dir, 'steam-art', '20_hero.missing'), '');
    const sg = {
      ...fakeSg(),
      heroes: async () => [{ url: 'https://cdn2.steamgriddb.com/hero/h1.png' }]
    };
    const manualHero = new Set(['s20']);
    const a = make({
      steamgrid: sg,
      fetch: async () => res(PNG),
      hasManualArt: (id, kind) => kind === 'hero' && manualHero.has(id),
      steamGate: createSteamGate({ dataDir: dir })
    });
    const r = await a.runOnce(shelf([
      game('s10', { source: 'steam', appid: '10', art: { front: 'c.jpg' } }),
      game('s20', { source: 'steam', appid: '20', art: { front: 'c.jpg' } })
    ]));
    assert.equal(r.got, 1);
    assert.ok(a.heroFor('s10'), 'baixou fundo automático para quem não tem fundo');
    assert.equal(a.heroFor('s20'), null, 'não baixou fundo automático para quem já tem fundo manual');
    await a.stop();
  });
});
