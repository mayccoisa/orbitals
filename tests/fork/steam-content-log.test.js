'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createContentLog, lerLinhas, novoLeitor, aplicarLog, velocidade } = require('../../main/fork/steam-content-log');

const H = '[2026-12-16 11:21:31] ';
const ler = (...linhas) => lerLinhas(novoLeitor(), linhas.map(l => H + l).join('\n')).apps;

test('motivo da parada vem antes do "Update Paused" e é guardado', () => {
  const a = ler(
    'AppID 10 state changed : Update Required,Fully Installed,Update Queued, (Not enough disk space)',
    'AppID 10 state changed : Update Required,Fully Installed,Update Paused,').get('10');
  assert.deepEqual(a, { estado: 'pausado', fase: '', motivo: 'disco' });
  assert.deepEqual(aplicarLog({ state: 'paused' }, a), { state: 'paused', reason: 'disco' });
});

test('suspenso por prioridade volta para a fila, sem motivo de erro', () => {
  const a = ler(
    'AppID 10 state changed : Update Required,Update Queued,Update Running,Update Started,',
    'AppID 10 App update changed : Running Update,Downloading,Staging,',
    'AppID 10 App update changed : Running Update,Stopping,',
    'AppID 10 App update changed : None',
    'AppID 10 state changed : Update Required,Update Queued,Update Started, (Suspended)').get('10');
  assert.equal(aplicarLog({ state: 'downloading' }, a).state, 'queued');
  assert.equal(a.motivo, '');
});

test('fases do que está rodando, e retomar apaga o motivo', () => {
  const fase = f => aplicarLog({ state: 'downloading', reason: 'disco' }, ler('AppID 10 App update changed : Running Update,' + f).get('10'));
  assert.deepEqual(fase('Downloading,Staging,'), { state: 'downloading', reason: '' });
  assert.equal(fase('Verifying Installed,').state, 'verifying');
  assert.equal(fase('Committing,').state, 'staging');
  assert.equal(fase('Preallocating,').state, 'starting');
});

test('atualização adiada não é fila, e o log não mexe em jogo instalado', () => {
  const a = ler('AppID 10 state changed : Update Required,Fully Installed, (Update delayed for 604775 secs)').get('10');
  assert.equal(aplicarLog({ state: 'downloading' }, a).state, 'update_required');
  const r = ler('AppID 10 App update changed : Running Update,Downloading,').get('10');
  assert.equal(aplicarLog({ state: 'installed' }, r).state, 'installed');
});

test('Steam aberta de novo: o que rodava antes espera na fila até ela retomar', () => {
  const a = ler('AppID 10 App update changed : Running Update,Downloading,', 'Client version: 1790903896').get('10');
  assert.equal(aplicarLog({ state: 'downloading', stateFlags: 1026 }, a, true).state, 'queued');
});

test('velocidade: última linha vale, em MB/s', () => {
  const { taxa } = lerLinhas(novoLeitor(), H + 'Current download rate: 80.000 Mbps\n' + H + 'Current download rate: 240.000 Mbps');
  assert.deepEqual(velocidade(taxa, taxa.em), { mbps: 240, mbPerSec: 30 });
  assert.deepEqual(velocidade(null, 0), { mbps: 0, mbPerSec: 0 });
});

test('leitura incremental: linha pela metade, arquivo trocado e velocidade velha', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-content-log-'));
  const arq = path.join(dir, 'logs', 'content_log.txt');
  let agora = new Date(2026, 11, 16, 11, 21, 40).getTime();
  const erros = [];
  const c = createContentLog({ log: (...a) => erros.push(a), agora: () => agora });
  try {
    assert.equal((await c.read(dir)).apps.size, 0); // ainda não existe
    fs.mkdirSync(path.dirname(arq));
    fs.writeFileSync(arq, H + 'Current download rate: 240.000 Mbps\r\n' + H + 'AppID 10 state changed : Update Required,Update Pau');
    let r = await c.read(dir);
    assert.deepEqual(r.speed, { mbps: 240, mbPerSec: 30 });
    assert.equal(r.apps.has('10'), false);
    fs.appendFileSync(arq, 'sed,\r\n');
    const [a, b] = await Promise.all([c.read(dir), c.read(dir)]);
    assert.equal(a.apps.get('10').estado, 'pausado');
    assert.equal(b.apps.get('10').estado, 'pausado');
    agora += 5 * 60 * 1000;
    assert.equal((await c.read(dir)).speed.mbps, 0);
    fs.writeFileSync(arq, H + 'AppID 11 state changed : Update Required,Update Queued,\r\n'); // menor: a Steam trocou o arquivo
    r = await c.read(dir);
    assert.equal(r.apps.get('11').estado, 'fila');
    assert.equal(r.apps.get('10').estado, 'pausado');
    // trocado e já maior do que a posição lida: só a identidade do arquivo denuncia
    fs.renameSync(arq, arq + '.old');
    fs.writeFileSync(arq, H + 'AppID 12 state changed : Update Required,Update Paused,\r\n' + (H + 'linha qualquer\r\n').repeat(20));
    assert.equal((await c.read(dir)).apps.get('12').estado, 'pausado');
    assert.deepEqual(erros, []);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
