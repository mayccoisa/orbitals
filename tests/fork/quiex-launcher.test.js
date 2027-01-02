'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const quiexMod = require('../../main/fork/quiex-launcher');

test('quiex-launcher: lê catalogo.json, deste-pc.json (com curinga * e %VAR%), artes e ignora ideias', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-quiex-'));
  try {
    const qRoot = path.join(tmp, 'Launcher');
    const pcDir = path.join(qRoot, 'Launcher deste PC');
    const art1 = path.join(pcDir, 'arte', 'jogo-a');
    const gOld = path.join(tmp, 'Jogar', 'Jogo A 0.1.0');
    const gNew = path.join(tmp, 'Jogar', 'Jogo A 0.4.2');
    const gWeb = path.join(tmp, 'WebGame');
    const nodeFake = path.join(tmp, 'node.exe');
    fs.mkdirSync(art1, { recursive: true });
    fs.mkdirSync(gOld, { recursive: true });
    fs.mkdirSync(gNew, { recursive: true });
    fs.mkdirSync(gWeb, { recursive: true });
    fs.writeFileSync(path.join(gOld, 'JogoA.exe'), 'old', 'utf8');
    fs.writeFileSync(path.join(gNew, 'JogoA.exe'), 'new', 'utf8');
    fs.writeFileSync(nodeFake, 'node', 'utf8');
    fs.writeFileSync(path.join(art1, 'capa.jpg'), 'jpg', 'utf8');
    fs.writeFileSync(path.join(art1, 'fundo.jpg'), 'jpg', 'utf8');
    fs.writeFileSync(path.join(art1, 'icone.png'), 'png', 'utf8');

    fs.writeFileSync(path.join(pcDir, 'catalogo.json'), JSON.stringify({
      titulo: 'Quiex Launcher',
      jogos: [
        { id: 'jogo-a', nome: 'Jogo A', pasta: 'Jogo A', categorias: ['Luta'], etapa: 'beta', frase: 'Porradaria', descricao: 'Descrição A' },
        { id: 'web-b', nome: 'Web B', pasta: 'Web B', categorias: ['Estudo'], etapa: 'beta', descricao: 'Roda no navegador' },
        { id: 'ideia-c', nome: 'Ideia C', etapa: 'ideia' }
      ]
    }), 'utf8');
    fs.writeFileSync(path.join(qRoot, 'deste-pc.json'), JSON.stringify({
      'jogo-a': { pasta: path.join(tmp, 'Jogar', 'Jogo A *'), exe: 'JogoA.exe' },
      'web-b': { pasta: gWeb, exe: nodeFake, args: 'server.mjs', abrir: 'http://localhost:3210' }
    }), 'utf8');

    const dataDir = path.join(tmp, 'orbitals-data');
    fs.mkdirSync(dataDir, { recursive: true });
    const q = quiexMod.createQuiexLauncher({ dataDir, env: { ORBITALS_QUIEX_DIR: qRoot } });
    await q.setDir(qRoot);

    const list = q.entries();
    assert.equal(list.length, 2);
    const a = list.find(g => g.id === 'quiex-jogo-a');
    const b = list.find(g => g.id === 'quiex-web-b');
    assert.ok(a && b);
    assert.equal(a.dir, gNew, 'curinga * escolhe a versão mais nova');
    assert.equal(a.artFiles.front, path.join(art1, 'capa.jpg'));
    assert.equal(a.artFiles.hero, path.join(art1, 'fundo.jpg'));
    assert.equal(a.artFiles.icon, path.join(art1, 'icone.png'));
    assert.equal(typeof a.info.genres, 'string');
    assert.equal(a.info.genres, 'Luta');
    assert.equal(b.openUrl, 'http://localhost:3210');
    assert.equal(b.args, 'server.mjs');
    assert.equal(q.getState().games, 2);
    assert.equal(q.artRoots().length, 1);

    // Remover desliga a biblioteca e limpa jogos
    await q.removeDir();
    assert.equal(q.entries().length, 0);
    assert.equal(q.getState().enabled, false);
    q.stop();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('recomp-setrows: quiexSec e quiexAct renderizam e acionam os comandos do Quiex Launcher', async () => {
  const mod = require('../../renderer/fork/recomp/recomp-setrows.js');
  const t = (k, p) => String(typeof k === 'object' ? (p && +p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (_, x) => (p && p[x] != null ? p[x] : ''));
  const ui = { sec: (h, d, b) => `[${h}|${b}]`, card: x => x, row: (h, s, a) => `${h}:${s}:${a}`, btn: (a, l) => `<${a}:${l}>`, esc: s => String(s) };
  const htmlFound = mod.quiexSec({ found: true, enabled: true, games: 3, root: 'C:\\Quiex' }, false, ui, t);
  assert.ok(htmlFound.includes('3 jogos em C:\\Quiex'));
  assert.ok(htmlFound.includes('<quiexPick:Alterar pasta>'));
  assert.ok(htmlFound.includes('<quiexRefresh:Atualizar>'));
  assert.ok(htmlFound.includes('<quiexRemove:Remover>'));

  const snap = { quiex: null };
  const f = {
    quiexPickDir: async () => ({ found: true, enabled: true, games: 2, root: 'C:\\Q' }),
    quiexRefresh: async () => ({ found: true, enabled: true, games: 4, root: 'C:\\Q' }),
    quiexRemoveDir: async () => ({ found: false, enabled: false, games: 0, root: '' })
  };
  assert.equal(await mod.quiexAct('quiexPick', f, snap, fn => fn(), t), 'Pasta do Quiex Launcher salva.');
  assert.equal(snap.quiex.games, 2);
  assert.equal(await mod.quiexAct('quiexRefresh', f, snap, fn => fn(), t), 'Quiex Launcher atualizado.');
  assert.equal(snap.quiex.games, 4);
  assert.equal(await mod.quiexAct('quiexRemove', f, snap, fn => fn(), t), 'Quiex Launcher removido da biblioteca.');
  assert.equal(snap.quiex.enabled, false);
});
