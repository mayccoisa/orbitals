'use strict';
// Toda interação da tela com o código do fork: o pedido chama a ação certa, com os dados limpos, e devolve o que a tela
// espera. A tabela é apoio/pedidos-da-tela.json; pedido novo sem linha reprova aqui, e portanto a versão.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { montar } = require('./apoio/pedidos');
const tabela = require('./apoio/pedidos-da-tela.json');

const RAIZ = path.join(__dirname, '..', '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-pedidos-'));
for (const f of ['foto.png', 'recomplauncher.exe', 'atualizar.bat']) fs.writeFileSync(path.join(TMP, f), 'x');
test.after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const texto = s => JSON.stringify(s).slice(1, -1);
const trocar = (v, de, para) => (v === undefined ? v : JSON.parse(JSON.stringify(v).split(texto(de)).join(texto(para))));
const real = v => trocar(v, '<TMP>', TMP);
const app = montar(real(tabela.padrao));

test('todo pedido registrado tem linha na tabela, e nenhuma linha sobrou', () => {
  assert.deepEqual(app.falta, [], 'variável do index.js que o simulador não achou');
  const na = Object.keys(tabela.pedidos);
  assert.deepEqual([...app.canais.keys()].filter(c => !na.includes(c)), [], 'pedido novo sem teste: acrescente em apoio/pedidos-da-tela.json');
  assert.deepEqual(na.filter(c => !app.canais.has(c)), [], 'linha de um pedido que não existe mais');
});

test('todo canal que o preload chama existe no processo principal', () => {
  const ler = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
  const donos = new Set([...app.canais.keys(), ...['main.js', 'main/fork/idioma.js', ...fs.readdirSync(path.join(RAIZ, 'main')).filter(f => f.endsWith('.js')).map(f => 'main/' + f)].flatMap(f => [...ler(f).matchAll(/(?:\bhandle|\bh|ipcMain\.(?:on|once|handle))\(\s*'([^']+)'/g)].map(m => m[1]))]);
  const pedidos = fs.readdirSync(RAIZ).filter(f => /^preload.*\.js$/.test(f)).flatMap(f => [...ler(f).matchAll(/\b(?:call|invoke|sendSync|ipcRenderer\.send)\(\s*'([^']+)'/g)].map(m => `${f}: ${m[1]}`));
  assert.ok(pedidos.length > 400, `só ${pedidos.length} canais achados: o formato do preload mudou`);
  assert.deepEqual(pedidos.filter(p => !donos.has(p.split(': ')[1])), []);
});

for (const [canal, linha] of Object.entries(tabela.pedidos)) {
  test(`pedido ${canal}`, async () => {
    app.responder(real({ ...tabela.padrao, ...(linha.respostas || {}) }));
    if (linha.antes) await app.pedir(linha.antes);
    const r = trocar(await app.pedir(canal, ...real(linha.pede)), TMP, '<TMP>');
    assert.deepEqual(r.chamou, linha.chama);
    if (linha.volta && linha.volta.tem) for (const k of linha.volta.tem) assert.ok(k in r.volta, `faltou ${k} na resposta`);
    else assert.deepEqual(r.volta, linha.volta);
  });
}

// Dado torto vindo da tela: pode recusar, mas com frase, nunca com erro de programação
test('nenhum pedido quebra com dado torto', async () => {
  const quebrou = [];
  app.responder(real(tabela.padrao));
  for (const canal of app.canais.keys()) {
    for (const torto of [undefined, null, 7, 'x'.repeat(6000), [], { id: { a: 1 }, gameId: [], items: 'x', ids: 5, perfis: 'x', novo: 'x', options: 3, settings: 'x' }]) {
      try { await app.pedir(canal, torto); } catch (e) {
        if (e instanceof TypeError || e instanceof ReferenceError || e instanceof RangeError) quebrou.push(`${canal} com ${String(JSON.stringify(torto)).slice(0, 30)}: ${e.message}`);
      }
    }
  }
  assert.deepEqual(quebrou, []);
});
