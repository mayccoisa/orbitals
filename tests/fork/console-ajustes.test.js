'use strict';
// [FORK] CONSOLE-AJUSTES-PLAN: filtro de idioma das Notícias, leitura da matéria completa e opções do jogo no Console.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { isAllowedNews, textLooksAllowed } = require('../../main/fork/news-lang');
const { extractArticle, createNewsReader } = require('../../main/fork/news-reader');
const news = require('../../main/fork/news');
const menu = require('../../renderer/fork/theme/console-game-menu');

const PARA = 'Este é um parágrafo longo o bastante sobre o jogo novo que saiu hoje para todas as plataformas e consoles. ';

describe('news-lang', () => {
  it('derruba notícia em russo mesmo com lang en (feed externo da Steam)', () => {
    assert.equal(isAllowedNews({ lang: 'en', title: 'Разработчики показали новый трейлер игры', summary: 'В сети появился новый геймплейный ролик с открытым миром.' }), false);
  });
  it('mantém português, inglês e espanhol', () => {
    assert.equal(isAllowedNews({ lang: 'pt-BR', title: 'Novo trailer de Zelda', summary: PARA }), true);
    assert.equal(isAllowedNews({ lang: 'en', title: 'New Zelda trailer', summary: 'The new trailer for the game shows the open world and the new dungeons that are coming this year.' }), true);
    assert.equal(isAllowedNews({ lang: 'es', title: 'Nuevo tráiler', summary: 'El nuevo tráiler del juego muestra el mundo abierto y las mazmorras que llegan este año para todos.' }), true);
  });
  it('campo de idioma fora da lista derruba', () => {
    assert.equal(isAllowedNews({ lang: 'de', title: 'Neues Spiel', summary: 'x' }), false);
  });
  it('CJK, árabe e alemão claro saem; título curto com uma palavra estrangeira fica', () => {
    assert.equal(textLooksAllowed('新しいゲームのトレーラーが公開されました'), false);
    assert.equal(textLooksAllowed('تم الإعلان عن لعبة جديدة اليوم'), false);
    assert.equal(textLooksAllowed('Das neue Spiel ist nicht nur für die Konsole, sondern auch für den PC und wird mit einer neuen Engine auf den Markt gebracht'), false);
    assert.equal(textLooksAllowed('Pokémon Legends: Z-A ganha data'), true);
  });
});

describe('news-reader extractArticle', () => {
  const html = `<html><head><title>T</title><meta property="og:title" content="Matéria &amp; teste"><meta property="og:site_name" content="Site X"></head>
    <body><nav><p>menu menu menu menu menu menu menu menu</p></nav><script>alert(1)</script>
    <article><h2>Subtítulo</h2><p>${PARA}</p><img src="/img/foto.jpg" alt="Foto"><img src="http://x.com/a.jpg"><img src="https://x.com/logo.png">
    <p>${PARA}2</p><p>curto</p><ul><li>Item de lista com texto suficiente</li></ul></article><footer><p>${PARA}rodapé</p></footer></body></html>`;
  const r = extractArticle(html, 'https://www.site.com/noticia', news.stripMarkup);
  it('título, site, blocos na ordem, sem script, nav e rodapé', () => {
    assert.equal(r.title, 'Matéria & teste');
    assert.equal(r.site, 'Site X');
    assert.deepEqual(r.blocks.map(b => b.t), ['h', 'p', 'img', 'p', 'li']);
    assert.ok(!JSON.stringify(r).includes('alert'));
    assert.ok(!JSON.stringify(r).includes('rodapé'));
  });
  it('imagem relativa vira https absoluta; http e logo ficam de fora', () => {
    const imgs = r.blocks.filter(b => b.t === 'img');
    assert.deepEqual(imgs.map(i => i.src), ['https://www.site.com/img/foto.jpg']);
  });
});

describe('news-reader read', () => {
  const page = `<html><body><article>${Array.from({ length: 6 }, (_, i) => `<p>${PARA}${i}</p>`).join('')}<img src="https://cdn.site.com/f.jpg"></article></body></html>`;
  const res = (body, { url = 'https://site.com/a', status = 200, type = 'text/html; charset=utf-8' } = {}) => ({
    ok: status < 400, status, url, headers: { get: k => (k === 'content-type' ? type : null) }, body: { text: body }
  });
  const readCapped = async (r, max) => { const b = Buffer.from(r.body.text); return b.length > max ? null : b; };
  const mk = (fetchImpl, urls = { n1: 'https://site.com/a', n2: 'http://site.com/b' }) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fk-reader-'));
    const calls = [];
    const reader = createNewsReader({ dataDir: dir, lookupUrl: id => urls[id] || '', readCapped, strip: news.stripMarkup, fetchImpl,
      localizeImage: async (u, d) => { calls.push([u, d]); return { url: 'bsfile:///x/f.jpg' }; } });
    return { reader, dir, calls };
  };
  it('id desconhecido e http são recusados sem rede', async () => {
    let hits = 0;
    const { reader } = mk(async () => { hits++; return res(page); });
    assert.equal((await reader.read('nada')).reason, 'unknown');
    assert.equal((await reader.read('n2')).reason, 'scheme');
    assert.equal(hits, 0);
  });
  it('lê, baixa a imagem na pasta temporária e guarda em memória', async () => {
    let hits = 0;
    const { reader, dir, calls } = mk(async () => { hits++; return res(page); });
    const r = await reader.read('n1');
    assert.equal(r.ok, true);
    assert.equal(r.blocks.filter(b => b.t === 'img')[0].src, 'bsfile:///x/f.jpg');
    assert.equal(calls[0][1], path.join(dir, 'news-leitura'));
    await reader.read('n1');
    assert.equal(hits, 1);
    await reader.clear();
    assert.equal(reader._t.cache.size, 0);
    assert.equal(fs.existsSync(path.join(dir, 'news-leitura')), false);
  });
  it('redirect para http, tipo errado, erro HTTP, página grande e texto curto viram falha clara', async () => {
    assert.equal((await mk(async () => res(page, { url: 'http://site.com/a' })).reader.read('n1')).reason, 'scheme');
    assert.equal((await mk(async () => res(page, { type: 'application/pdf' })).reader.read('n1')).reason, 'type');
    assert.equal((await mk(async () => res(page, { status: 404 })).reader.read('n1')).reason, 'http');
    assert.equal((await mk(async () => res('x'.repeat(3 * 1024 * 1024))).reader.read('n1')).reason, 'size');
    const short = await mk(async () => res('<p>pouco texto aqui dentro da página</p>')).reader.read('n1');
    assert.equal(short.reason, 'extract');
    assert.match(short.error, /texto/);
    assert.equal((await mk(async () => { throw new Error('offline'); }).reader.read('n1')).reason, 'net');
  });
});

describe('console-game-menu', () => {
  const all = { status: true, rename: true, coverSearch: true, coverOwn: true };
  it('jogo local (kind steam) recebe status, nome e capa', () => {
    assert.deepEqual(menu.actionsFor({ id: 'local-abc', kind: 'steam', source: 'local' }, all), ['status', 'rename', 'cover-search', 'cover-own']);
  });
  it('jogo Web troca o endereço e sai da Biblioteca, sem pasta', () => {
    assert.deepEqual(menu.actionsFor({ id: 'web-0123456789abcdef', kind: 'steam', source: 'web' }, { ...all, openGameFolder: true, web: true }), ['status', 'rename', 'cover-search', 'cover-own', 'web-url', 'web-remove']);
  });
  it('ROM só recebe status; sem id nada', () => {
    assert.deepEqual(menu.actionsFor({ id: 'snes:x.sfc', kind: 'rom' }, all), ['status']);
    assert.deepEqual(menu.actionsFor({ kind: 'steam' }, all), []);
  });
  it('statusOf lê cfg.games', () => {
    assert.equal(menu.statusOf({ games: { a: { status: 'playing' } } }, 'a'), 'playing');
    assert.equal(menu.statusOf({}, 'a'), '');
  });
});
