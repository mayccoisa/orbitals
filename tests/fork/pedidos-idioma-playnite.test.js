'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const wt = require('node:worker_threads');
const { ligar } = require('../../main/fork/idioma');

test('fork:idioma responde o idioma salvo, e fork:idioma:recarregar recarrega a janela que pediu', () => {
  const canais = {}, logs = [], cfg = { ui: { language: '' } };
  ligar({ on: (c, f) => { canais[c] = f; } }, () => cfg, { commandLine: { hasSwitch: () => false }, getPreferredSystemLanguages: () => ['en-US'] }, (...a) => logs.push(a.join(' ')));
  const perguntar = () => { const e = {}; canais['fork:idioma'](e); return e.returnValue; };
  assert.equal(perguntar(), 'en'); // primeira abertura: o idioma do Windows
  cfg.ui.language = 'pt';
  assert.equal(perguntar(), 'pt');
  let vezes = 0;
  canais['fork:idioma:recarregar']({ sender: { reload: () => vezes++ } });
  assert.equal(vezes, 1);
  canais['fork:idioma:recarregar']({ sender: { reload: () => { throw new Error('janela fechada'); } } }); // não derruba o app
  assert.match(logs.at(-1), /janela fechada/);
});

test('importar do Playnite junta as conquistas e não apaga a que já estava ganha', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-playnite-')), Original = wt.Worker, pedidos = [];
  let resultado;
  // o leitor do banco do Playnite roda em outra thread: aqui ele responde na hora, com dados inventados
  wt.Worker = class { constructor(_, o) { pedidos.push(o.workerData); } once(nome, f) { if (nome === 'message') setImmediate(() => f(resultado)); return this; } terminate() {} };
  t.after(() => { wt.Worker = Original; fs.rmSync(dir, { recursive: true, force: true }); });
  delete require.cache[require.resolve('../../main/fork/achievements')];
  const eventos = [], m = require('../../main/fork/achievements').createAchievementsManager({ dataDir: dir, onEvent: e => eventos.push(e.type) });
  t.after(() => m.stop());
  const banco = ganhou => ({ result: { file: path.join(dir, 'banco.db'),
    games: [{ Id: 1, ProgressId: 7, ProviderKey: 'Epic', ProviderGameId: 'abc', GameName: 'Jogo de teste', TotalAchievements: 2 }],
    definitions: [{ UserGameProgressId: 7, ApiName: 'um', DisplayName: 'Primeira', Unlocked: ganhou, UnlockTimeUtc: ganhou ? '2026-01-02T03:04:05Z' : null }, { UserGameProgressId: 7, ApiName: 'dois', DisplayName: 'Segunda', Unlocked: 0 }] } });
  resultado = banco(1);
  assert.deepEqual(await m.importPlaynite('C:\\playnite\\banco.db'), { imported: 1, achievements: 2 });
  assert.deepEqual(pedidos[0], { task: 'import', file: 'C:\\playnite\\banco.db' });
  assert.ok(eventos.includes('import'));
  const ganhas = async () => (await m.game('Epic:abc')).achievements.filter(a => a.unlocked).map(a => a.id);
  assert.deepEqual(await ganhas(), ['um']);
  resultado = banco(0); // o Playnite foi limpo e diz que ela não está ganha
  await m.importPlaynite();
  assert.deepEqual(await ganhas(), ['um']);
  resultado = { error: 'banco não encontrado' };
  await assert.rejects(m.importPlaynite('C:\\nada.db'), /banco não encontrado/);
  resultado = banco(1);
  assert.equal((await m.importPlaynite()).imported, 1); // a falha não prende a importação seguinte
});
