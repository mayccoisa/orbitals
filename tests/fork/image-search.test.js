// [FORK] Busca de imagens e capas padrão (CONSOLE-AJUSTES-PLAN D10 a D15)
const test = require('node:test');
const assert = require('node:assert');
const s = require('../../main/fork/image-search');
const dc = require('../../renderer/fork/theme/default-covers');

test('parser do Google lê miniatura, original, altura e largura e descarta http', () => {
  const html = 'x["https://encrypted-tbn0.gstatic.com/images?q\u003dtbn:A",180,270],["https://cdn.ex.com/capa.jpg",900,600]y'
    + '["https://encrypted-tbn0.gstatic.com/b",1,1],["http://inseguro.com/a.png",10,10]';
  const r = s.parseGoogle(html);
  assert.strictEqual(r.length, 1);
  assert.deepStrictEqual(r[0], { thumb: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:A', url: 'https://cdn.ex.com/capa.jpg', h: 900, w: 600 });
});
test('parser do DuckDuckGo lê results[] e ignora lixo', () => {
  const r = s.parseDdg(JSON.stringify({ results: [{ thumbnail: 'https://tse.mm.bing.net/t', image: 'https://ex.com/i.png', width: 512, height: 512 }, { thumbnail: 'javascript:1', image: 'https://ex.com/j.png' }] }));
  assert.deepStrictEqual(r, [{ thumb: 'https://tse.mm.bing.net/t', url: 'https://ex.com/i.png', w: 512, h: 512 }]);
  assert.deepStrictEqual(s.parseDdg('não é json'), []);
});
test('URL de busca por tipo leva o filtro certo', () => {
  assert.match(s.googleUrl('Hollow Knight', 'cover'), /imagesize%3A600x900/);
  assert.match(s.googleUrl('Hollow Knight', 'icon'), /tbs=ic:trans/);
  assert.match(s.googleUrl('Hollow Knight', 'hero'), /wallpaper/);
});
test('escolha aceita só id de resultado; imagem validada pelos bytes', async () => {
  assert.strictEqual(s.validId('0123456789abcdef'), true);
  for (const v of ['https://ex.com/a.png', 'C:/x.png', '../a', '', null]) assert.strictEqual(s.validId(v), false);
  const api = s.createImageSearch({ dataDir: require('os').tmpdir(), log() {}, saveCover: async () => { throw new Error('não deveria salvar'); } });
  assert.strictEqual((await api.choose('https://ex.com/a.png')).ok, false);
  assert.strictEqual((await api.choose('0123456789abcdef')).ok, false);
  assert.strictEqual(s.sniff(Buffer.from([0xff, 0xd8, 0xff, 0, 0, 0, 0, 0, 0, 0, 0, 0])), 'jpg');
  assert.strictEqual(s.sniff(Buffer.from('<html><body>oi</body></html>')), null);
});
test('capa padrão: o mesmo nome cai sempre na mesma arte, e são 4', () => {
  assert.deepStrictEqual(dc.ids, ['orbita', 'horizonte', 'constelacao', 'eclipse']);
  assert.strictEqual(dc.pick('Hollow Knight').id, dc.pick('hollow knight').id);
  assert.strictEqual(dc.hash('Hollow Knight'), dc.hash('Hollow Knight'));
  assert.strictEqual(dc.url('Celeste'), dc.url('Celeste')); // data URI cacheado por arte
  const seen = new Set(['A', 'Bb', 'Celeste', 'Doom', 'Hades', 'Portal 2', 'Tetris', 'Zelda'].map(n => dc.pick(n).id));
  assert.ok(seen.size >= 3);
});

test('ícone e fundo escolhidos saem do índice em memória, sem consultar o disco por jogo', async () => {
  const fs = require('fs'); const os = require('os'); const path = require('path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-art-'));
  try {
    fs.mkdirSync(path.join(dir, 'fork-game-art', 'hero'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'fork-game-art', 'hero', 'local_celeste.png'), 'x');
    fs.writeFileSync(path.join(dir, 'fork-game-art', 'hero', 'leia-me.txt'), 'x');
    assert.strictEqual(await s.loadGameArtIndex(dir), 1);
    assert.strictEqual(s.gameArtFile(dir, 'local:celeste', 'hero'), path.join(dir, 'fork-game-art', 'hero', 'local_celeste.png'));
    assert.strictEqual(s.gameArtFile(dir, 'local:celeste', 'icon'), null);
    assert.strictEqual(s.gameArtFile(dir, 'outro', 'hero'), null);
    // depois de indexado, apagar o arquivo não faz o buildLibrary tocar o disco: a resposta vem da memória
    const orig = fs.statSync; let chamadas = 0; fs.statSync = (...a) => { chamadas++; return orig(...a); };
    try { s.gameArtFile(dir, 'local:celeste', 'hero'); } finally { fs.statSync = orig; }
    assert.strictEqual(chamadas, 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
