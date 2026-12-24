'use strict';
// [FORK] STEAM-CONTAS-NUVEM-PLAN, fatia 2: o que a tela diz e faz com a Steam na conta do Orbitals (renderer/fork/util/steam-conta.js).
// O efeito no DOM, nos dois modos e por controle, está em scripts/regressao/steam-conta.mjs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const SC = require('../../renderer/fork/util/steam-conta.js');
const { createSteamDownloadsManager } = require('../../main/fork/steam-downloads.js');

const base = { ligada: true, temChave: true, daConta: false, envia: false, perguntar: true, recusada: false, pendente: false, apagando: false };
// resposta: o que a pessoa escolhe na janela; volta: o que o processo principal devolve
function tela({ st = {}, resposta = null, volta = { ok: true, code: '' }, cfg = { steamId: '76561190000000000', hasApiKey: true } } = {}) {
  const v = { estado: { ...base, ...st }, envios: [], acoes: [], janelas: [], avisos: [], abriu: [], ouvir: null };
  globalThis.boxshelf = { fork: {
    steamContaState: async () => v.estado,
    steamContaDefinirEnvio: async liga => { v.envios.push(liga); if (volta.ok) Object.assign(v.estado, { envia: liga, perguntar: false }); return volta; },
    steamDownloadsAction: async o => { v.acoes.push(o); return { ok: true }; }
  } };
  const abrir = tipo => async o => { v.janelas.push({ tipo, ...o }); return resposta; };
  globalThis.FORK_CONFIRM = { ask: abrir('ask'), pick: abrir('pick') };
  globalThis.FORK_STEAM_DOWNLOADS = { getState: () => ({ config: cfg }), openPage: o => v.abriu.push(o) };
  globalThis.BS_FORK_BRIDGE = { toast: m => v.avisos.push(m) };
  return v;
}
test.after(() => { for (const k of ['boxshelf', 'FORK_CONFIRM', 'FORK_STEAM_DOWNLOADS', 'BS_FORK_BRIDGE', 'FORK_BG_ACTIVITY']) delete globalThis[k]; });

test('D2: a pergunta aparece uma vez; "Usar em todos" envia, "Só neste aparelho" não, e fechar não é resposta', async () => {
  let v = tela({ resposta: 'sim' });
  assert.match(await SC.perguntar(), /^Pronto/);
  assert.deepEqual(v.envios, [true]);
  assert.equal(await SC.perguntar(), '');
  assert.equal(v.janelas.length, 1, 'respondida, não volta');

  v = tela({ resposta: 'nao' });
  assert.equal(await SC.perguntar(), 'A chave fica só neste aparelho.');
  assert.deepEqual(v.envios, [false]);

  v = tela({ resposta: null });
  assert.equal(await SC.perguntar(), '');
  assert.deepEqual(v.envios, [], 'fechou sem escolher: nada sobe');
});

test('D2: sem conta, sem chave ou já respondida, salvar não abre janela', async () => {
  for (const st of [{ perguntar: false }, { ligada: false, perguntar: false }, { temChave: false, perguntar: false }]) {
    const v = tela({ st, resposta: 'sim' });
    assert.equal(await SC.perguntar(), '');
    assert.deepEqual([v.janelas, v.envios], [[], []]);
  }
});

test('D9: ligar vai direto; desligar diz que os outros aparelhos continuam com a chave, e cancelar não muda nada', async () => {
  let v = tela({ st: { perguntar: false } });
  await SC.alternar();
  assert.deepEqual([v.envios, v.janelas.length], [[true], 0]);

  v = tela({ st: { envia: true, perguntar: false }, resposta: false });
  assert.equal(await SC.alternar(), '');
  assert.deepEqual(v.envios, []);
  assert.match(v.janelas[0].note, /já receberam continuam com ela/);

  v = tela({ st: { envia: true, perguntar: false }, resposta: true });
  await SC.alternar();
  assert.deepEqual(v.envios, [false]);

  v = tela({ st: { ligada: false, perguntar: false } });
  assert.match(await SC.alternar(), /Primeiro entre/);
  assert.deepEqual(v.envios, []);
});

test('a resposta do servidor vira texto: recusada, sem internet e sem conta', async () => {
  for (const [code, re] of [['recusada', /não aceitou a chave/], ['pendente', /Sem resposta da nuvem/], ['sem-conta', /Primeiro entre/]]) {
    tela({ resposta: 'sim', volta: { ok: false, code } });
    assert.match(await SC.perguntar(), re);
  }
});

test('a linha diz de onde a chave veio e o que ficou faltando', () => {
  const sub = st => SC.view({ ...base, ...st });
  assert.match(sub({ daConta: true, envia: true }).sub, /veio da sua conta/);
  assert.match(sub({}).sub, /só neste aparelho/);
  assert.match(sub({ temChave: false }).sub, /outro aparelho/);
  assert.match(sub({ envia: true, temChave: false }).sub, /falta salvar a chave/);
  assert.match(sub({ ligada: false }).sub, /Primeiro entre/);
  assert.deepEqual([{ recusada: true }, { envia: true, pendente: true }, { apagando: true, pendente: true }].map(s => sub(s).warn), [true, true, true]);
  assert.match(sub({ apagando: true, pendente: true }).sub, /apagar/);
  assert.equal(sub({ envia: true }).on, true);
});

test('o que falta para ver os não instalados: chave, SteamID, nada, e silêncio enquanto carrega', async () => {
  tela({ st: { ligada: true } }); await SC.estado();
  assert.match(SC.falta({ steamId: '', hasApiKey: false }), /envie de um aparelho/);
  assert.match(SC.falta({ steamId: '', hasApiKey: true }), /SteamID64/);
  assert.equal(SC.falta({ steamId: '76561190000000000', hasApiKey: true }), '');
  assert.equal(SC.falta({ hasApiKey: false, carregando: true }), '');
  assert.equal(SC.botaoFalta('back:x'), '', 'nada falta: sem botão');
  tela({ st: { ligada: false } }); await SC.estado();
  assert.match(SC.falta({ hasApiKey: false }), /entre na conta do Orbitals/);
});

test('o aviso da central abre a pergunta; já respondida, abre onde o interruptor fica', async () => {
  let v = tela({ resposta: 'sim' });
  await SC.abrir();
  assert.deepEqual([v.envios, v.avisos.length, v.abriu.length], [[true], 1, 0]);
  v = tela({ st: { perguntar: false } });
  await SC.abrir();
  assert.deepEqual([v.janelas.length, v.abriu], [0, [{ tab: 'config' }]]);
});

test('dois toques em Salvar abrem uma pergunta só', async () => {
  const v = tela({ resposta: 'sim' });
  await Promise.all([SC.perguntar(), SC.perguntar()]);
  assert.deepEqual([v.janelas.length, v.envios], [1, [true]]);
});

test('antes de perguntar, a Steam confere a chave: erro vira texto, e sem chave não há erro', async () => {
  tela();
  for (const [volta, re] of [[async () => { throw new Error('HTTP 403'); }, /Não conectou: HTTP 403/], [async () => ({ ok: false, reason: 'missing_steam_id', error: 'sem id' }), /sem id/],
    [async () => ({ ok: false, reason: 'missing_api_key', error: 'x' }), /^$/], [async () => ({ ok: true }), /^$/]]) {
    globalThis.boxshelf.fork.steamDownloadsRefreshOwned = volta;
    assert.match(await SC.conferir(), re);
  }
});

test('salvar só a chave já muda o estado que a tela ouve, sem jogo novo na lista', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-sig-')), vistos = [];
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const m = createSteamDownloadsManager({ dataDir: dir, safeStorage: null, getSteamPath: () => dir, log: () => {}, onChanged: s => vistos.push(s.config.hasApiKey) });
  await m.refresh({ emit: true });
  await m.setConfig({ apiKey: 'A'.repeat(32) });
  await m.refresh({ emit: true }); await m.refresh({ emit: true });
  assert.deepEqual(vistos, [false, true]);
  m.dispose();
});

test('D8: sem a Steam, a janela oferece baixar; só o "sim" abre a página', async () => {
  let v = tela({ resposta: false });
  assert.match(await SC.semSteam(), /precisa da Steam/);
  assert.deepEqual(v.acoes, []);
  v = tela({ resposta: true });
  await SC.semSteam();
  assert.deepEqual(v.acoes, [{ action: 'getSteam' }]);
});

test('D8: sem o programa, nenhum steam:// sai; a página de baixar é fixa e ignora o que a tela mandar', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-sem-steam-')), abertos = [];
  let tem = false;
  const mgr = createSteamDownloadsManager({ dataDir: dir, getSteamPath: () => '', openExternal: async u => { abertos.push(u); }, temSteam: () => tem });
  try {
    for (const action of ['install', 'update', 'run', 'validate', 'openDownloads']) assert.deepEqual(await mgr.triggerAction({ action, appid: '570' }), { ok: false, code: 'sem-app', store: 'steam' });
    assert.deepEqual(abertos, []);
    await mgr.triggerAction({ action: 'getSteam', appid: 'https://exemplo.invalid', url: 'https://exemplo.invalid' });
    assert.deepEqual(abertos, ['https://store.steampowered.com/about/']);
    await assert.rejects(mgr.triggerAction({ action: 'qualquer', appid: '570' }));
    tem = true;
    assert.equal((await mgr.triggerAction({ action: 'install', appid: '570' })).uri, 'steam://install/570');
  } finally { mgr.dispose(); fs.rmSync(dir, { recursive: true, force: true }); }
});
