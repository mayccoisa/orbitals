'use strict';
// Regras puras da área "Na nuvem" (docs/MODS-NUVEM-PLAN.md, fatia 4), as mesmas nos dois modos.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const V = require('../../renderer/fork/mods/mods-cloud-view');

const cloud = (extra = {}, nuvem = {}) => ({
  ok: true, erro: null, igual: null, mudouNaNuvem: false,
  nuvem: { enviadoEm: '2026-12-21T12:00:00Z', aparelhoNome: 'PC', desteAparelho: false, bytes: 90 * 1024 ** 2, bytesDownload: 38 * 1024 ** 2,
    mods: ['A', 'B', 'C', 'D'].map(nome => ({ nome, noAparelho: null })), ...nuvem },
  ...extra
});
const ids = v => v.acoes.map(a => a.id + (a.primary ? '*' : ''));

test('cada estado tem as ações que fazem sentido', () => {
  const v = (c, n, o) => V.cloudView(c, { localCount: n, ...o });
  const rows = [
    [v(null, 3), 'consultando', [], false],
    [v(cloud({ nuvem: null }), 0), 'vazio', [], false],
    [v(cloud({ nuvem: null }), 3), 'so-aqui', ['enviar*'], false],
    [v(cloud(), 0), 'so-nuvem', ['baixar*'], true],
    [v(cloud({ igual: true }), 4), 'igual', [], true],
    [v(cloud({ igual: false }), 3), 'diferente', ['enviar*', 'baixar'], true],
    [v(cloud({ igual: false, mudouNaNuvem: true }), 3), 'diferente', ['enviar', 'baixar*'], true],
    [v(cloud(), 3), 'sem-comparar', ['enviar*', 'baixar'], true],
    [v(cloud({ igual: true }), 4, { conferindo: true }), 'conferindo', [], true],
    [v(cloud({ nuvem: null, erro: { codigo: 'SEM_CONTA', mensagem: 'Entre.' } }), 3), 'sem-conta', ['entrar*'], false],
    [v(cloud({ nuvem: null, erro: { codigo: 'REDE', mensagem: 'Sem internet.' } }), 3), 'erro', ['atualizar'], false],
    [v(cloud(), 3, { conflito: {} }), 'conflito', ['resolver*'], true]
  ];
  for (const [got, estado, acoes, tirar] of rows) assert.deepEqual([got.estado, ids(got), got.tirar], [estado, acoes, tirar]);
});

test('só na nuvem: diz quantos, de quem, o tamanho do download e os nomes', () => {
  const v = V.cloudView(cloud(), { localCount: 0 });
  assert.equal(v.titulo, '4 mods de PC · 38 MB');
  assert.deepEqual(v.nomes, ['A', 'B', 'C', 'D']);
  assert.equal(V.cloudView(cloud({}, { desteAparelho: true, bytesDownload: 1024 }), {}).titulo, '4 mods deste aparelho · 1 KB');
});

test('não sabe se é igual: não afirma nem que falta', () => {
  const v = V.cloudView(cloud(), { localCount: 2 });
  assert.doesNotMatch(v.titulo + v.texto, /igual|diferente|não est/i);
  const d = V.cloudView(cloud({ igual: false }, { mods: [{ nome: 'A', noAparelho: true }, { nome: 'B', noAparelho: false }] }), { localCount: 1 });
  assert.equal(d.texto, 'Nuvem: 2 mods de PC. Aqui: 1 mod. 1 da nuvem não está aqui.');
});

test('progresso: fase em palavras, porcentagem e até quando cancela', () => {
  assert.deepEqual(V.progressView('baixar', null), { texto: 'Preparando o download', pct: null, medida: '', podeCancelar: true });
  assert.deepEqual(V.progressView('baixar', { fase: 'baixando', feito: 1024 ** 2, total: 4 * 1024 ** 2 }), { texto: 'Baixando da nuvem', pct: 25, medida: '1 MB de 4 MB', podeCancelar: true });
  assert.deepEqual(V.progressView('baixar', { fase: 'aplicando', feito: 0, total: 1 }), { texto: 'Aplicando no jogo', pct: null, medida: '', podeCancelar: false });
  assert.equal(V.progressView('importar', { fase: 'copiando', feito: 9, total: 5 }).pct, 100);
  assert.equal(V.progressView('enviar', { fase: 'enviando', feito: 0, total: 0 }).pct, null);
  assert.equal(V.progressView('remover', null).podeCancelar, false);
});

test('tamanhos', () => {
  assert.deepEqual([0, 512, 1536, 38 * 1024 ** 2, 1024 ** 2 - 1, 1.5 * 1024 ** 3].map(V.fmtSize), ['0 B', '512 B', '1,5 KB', '38 MB', '1 MB', '1,5 GB']);
  assert.deepEqual([NaN, -1, undefined].map(V.fmtSize), ['', '', '']);
});

test('pergunta ao abrir o jogo: só com novidade de outro aparelho, e uma vez por envio', () => {
  const c = (extra = {}, nuvem = {}) => cloud({ mudouNaNuvem: true, modsLocais: 0, ...extra }, { revisao: 'r1', ...nuvem });
  const o = V.offerView(c());
  assert.equal(o.titulo, 'Baixar os mods deste jogo?');
  assert.match(o.texto, /^PC enviou 4 mods em 21\/12\/2026 às/);
  assert.match(o.detalhe, /^Download de 38 MB/);
  assert.deepEqual([o.revisao, o.nomes.length], ['r1', 4]);
  assert.equal(V.offerView(c({ igual: false, modsLocais: 2 }, { mods: [{ nome: 'A', noAparelho: true }, { nome: 'B', noAparelho: false }] })).detalhe.split('. ')[0], '1 da nuvem não está aqui');
  assert.equal(V.offerView(c(), 'r1'), null, 'já respondeu Agora não');
  assert.ok(V.offerView(c({}, { revisao: 'r2' }), 'r1'), 'envio novo pergunta de novo');
  const nao = { 'sem resposta': null, 'nada na nuvem': cloud({ nuvem: null }), 'enviado daqui': c({}, { desteAparelho: true }), 'já sincronizado': c({ mudouNaNuvem: false }), igual: c({ igual: true }), 'em operação': c({ operacao: 'baixar' }), erro: c({ erro: { codigo: 'REDE' } }), vazia: c({}, { mods: [] }) };
  for (const [caso, v] of Object.entries(nao)) assert.equal(V.offerView(v), null, caso);
});

test('conflito e resultado', () => {
  assert.match(V.conflictText({ aparelhoNome: 'ROG Ally', enviadoEm: '2026-12-21T12:00:00Z', revisao: 'r' }), /^ROG Ally enviou mods deste jogo em 21\/12\/2026 às \d\d:\d\d\. Substituir/);
  assert.match(V.conflictText({ removidoDaNuvem: true }), /tirou os mods/);
  assert.equal(V.resultText('baixar', { baixados: 4, substituidos: 1 }), '4 mods baixados. 1 trocado pela versão da nuvem.');
  assert.equal(V.resultText('importar', { importados: 3, jaExistiam: 1, needsGameDir: true }), '3 mods importados. 1 já estava aqui. Escolha a pasta do jogo para ativar.');
  assert.equal(V.resultText('enviar', { canceled: true }), 'Cancelado. Nada mudou no jogo.');
  assert.deepEqual(V.resultNotes({ avisos: ['x', 'x'], ignorados: [{ nome: 'M', motivo: 'vazio' }] }), ['x', 'M: vazio']);
});

test('perfil: conta só os mods e mostra o motivo do que não importa', () => {
  const p = V.profileView({ id: '1', nome: 'Default', gerenciadorNome: 'r2modman', suportado: true, avisos: [], mods: [{ tipo: 'carregador' }, { tipo: 'mod' }, { tipo: 'config' }] });
  assert.equal(p.resumo, 'r2modman · 1 mod');
  assert.deepEqual(V.profileView({ suportado: false, motivo: 'Sem BepInEx', mods: [] }).notas, ['Sem BepInEx']);
});

test('paridade: os dois modos usam o mesmo controlador e oferecem importar', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');
  for (const [f, mount] of [['renderer/fork/theme/console-mods.js', 'mountConsole'], ['renderer/fork/desktop/desktop-game-tabs.js', 'mountDesktop']]) {
    const src = read(f);
    assert.ok(src.includes(mount) && src.includes('data-md="import"') && src.includes('openImport('), f);
    assert.doesNotMatch(src, /modsCloud(State|Upload|Download)/, 'a nuvem só pelo controlador');
  }
});
