'use strict';
// O mesmo de pedidos-da-tela.test.js para os pedidos do código original (main.js e main/updateflow.js): cada um chama a
// ação certa, com os dados certos, e devolve o que a tela espera. A tabela é apoio/pedidos-do-main.json.
const test = require('node:test');
const assert = require('node:assert/strict');
const { montar } = require('./apoio/pedidos-main');
const tabela = require('./apoio/pedidos-do-main.json');

const canais = [...montar(tabela.padrao).canais.keys()];
// quem devolve promessa que nunca volta não pode prender a suíte
const comPrazo = p => { let t; return Promise.race([p, new Promise((_, n) => { t = setTimeout(() => n(new Error('sem resposta em 5 s')), 5000); })]).finally(() => clearTimeout(t)); };

test('todo pedido do main.js tem linha na tabela, e nenhuma linha sobrou', () => {
  const na = Object.keys(tabela.pedidos);
  assert.deepEqual(canais.filter(c => !na.includes(c)), [], 'pedido novo sem teste: acrescente em apoio/pedidos-do-main.json');
  assert.deepEqual(na.filter(c => !canais.includes(c)), [], 'linha de um pedido que não existe mais');
});

for (const [canal, linha] of Object.entries(tabela.pedidos)) {
  test(`pedido ${canal}`, async () => {
    const app = montar({ ...tabela.padrao, ...(linha.respostas || {}) }); // um app por pedido: o que um guarda não chega no outro
    if (linha.antes) await app.pedir(linha.antes);
    const r = await comPrazo(app.pedir(canal, ...structuredClone(linha.pede)));
    assert.deepEqual(r.chamou, linha.chama);
    if (linha.volta && linha.volta.tem) for (const k of linha.volta.tem) assert.ok(k in r.volta.data, `faltou ${k} na resposta`);
    else if (canal === 'app:reportProblem') assert.equal(r.volta.ok, true); // o nome do arquivo leva a data
    else assert.deepEqual(r.volta, linha.volta);
  });
}

// wum:done só existe enquanto a janela escondida trabalha: não aparece no registro do começo
test(tabela.proprios['wum:done'], async () => {
  const app = montar(tabela.padrao);
  app.faz('helpers')['a.html'] = { q: Promise.resolve(), w: app.janela, ready: Promise.resolve(true), cur: null };
  const trabalho = app.faz('helperJob')('a.html', async () => ({ pagina: 1 }), 1000);
  await new Promise(r => setImmediate(r));
  assert.deepEqual(app.chamadas.at(-1), ['tela.send', 'wum:model', { pagina: 1 }]);
  await app.canais.get('wum:done')(null, ['folha']);
  assert.deepEqual(await comPrazo(trabalho), { err: null, pages: ['folha'] });
  assert.equal(app.canais.has('wum:done'), false, 'o ouvinte tem de sair no fim do trabalho');
});

// Backup sem marcar "incluir chaves" e relato de problema saem do PC da pessoa: nenhuma chave pode ir junto
test('backup e relato de problema não levam chave, token nem senha', async () => {
  const segredos = ['segredo-da-chave', 'segredo-do-ra', 'segredo-do-token'];
  const cfg = { keys: { steamgriddb: segredos[0] }, ra: { user: 'alguem', key: segredos[1] }, romm: { server: 'https://exemplo.com', token: segredos[2] } };
  for (const canal of ['settings:backup', 'app:reportProblem']) {
    const app = montar({ ...tabela.padrao, cfg, arquivos: { 'C:\\faz-de-conta\\data\\boxshelf.log': `erro com ${segredos[1]} no endereço` } });
    const r = await comPrazo(app.pedir(canal, {}));
    assert.equal(r.volta.data.ok, true, canal);
    const escrito = app.inteiras.filter(([n]) => /writeFile/.test(n)).map(x => String(x[2])).join('\n');
    assert.ok(escrito.length > 500, `${canal} não gravou nada`);
    assert.deepEqual(segredos.filter(s => escrito.includes(s)), [], canal);
  }
});

// Dado torto vindo da tela: o pedido pode recusar, mas nunca lançar erro solto, que derrubaria o app
test('nenhum pedido do main.js lança erro com dado torto', async () => {
  const quebrou = [];
  for (const canal of canais) for (const torto of [undefined, null, 7, [], { id: { a: 1 }, file: 5, systemId: {}, items: 'x', ids: 5, choices: 3, patch: 'x', paths: 7 }]) {
    try { await comPrazo(montar(tabela.padrao).pedir(canal, torto)); } catch (e) { quebrou.push(`${canal} com ${JSON.stringify(torto)}: ${e.message}`); }
  }
  assert.deepEqual(quebrou, []);
});

// A tela pode mandar qualquer coisa: endereço que não é da web e arquivo fora das pastas de jogos param no main.js
test('endereço perigoso e arquivo fora das pastas de jogos são recusados sem abrir nada', async () => {
  const { inDir } = require('../../main/paths');
  const passou = [];
  const tentar = async (canal, pede) => {
    const app = montar({ ...tabela.padrao, inDir });
    const r = await comPrazo(app.pedir(canal, pede));
    const abriu = app.chamadas.filter(([n]) => /^(shell\.open|launcher\.launch|companion\.qrSvg|processo\.|fs\.(write|rm|unlink|rename)|config\.save)/.test(n));
    const calado = canal === 'trailer:open'; // este não abre e responde como se tivesse aberto
    if ((r.volta.ok && r.volta.data && !calado) || abriu.length) passou.push(`${canal} ${JSON.stringify(pede)} → ${JSON.stringify(r.volta).slice(0, 80)} ${abriu.map(x => x[0])}`);
  };
  for (const url of ['file:///C:/Windows/System32/calc.exe', 'javascript:alert(1)', 'C:\\Windows\\System32\\calc.exe', 'ms-settings:']) {
    for (const canal of ['app:openExternal', 'trailer:open']) await tentar(canal, { url });
    await tentar('app:qr', { text: url });
  }
  for (const canal of ['launch:game', 'game:rename', 'trailer:choices', 'shots:more', 'manuals:reject', 'manuals:repair']) await tentar(canal, { systemId: 'snes', file: 'C:\\Windows\\System32\\calc.exe', title: 'x' });
  await tentar('art:choose', { id: 'snes:C:\\Windows\\System32\\calc.exe' });
  assert.deepEqual(passou, []);
});
