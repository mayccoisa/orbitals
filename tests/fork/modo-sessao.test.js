'use strict';
// [FORK] Recarregar a janela (trocar o idioma) não é abrir o app de novo: quem estava no Desktop continua no Desktop,
// mesmo com "Abrir o Orbitals em" no Console. Defeito achado pela suíte de tela em 06/12/2026: trocar o idioma no
// Desktop recarregava a página e o init seguia o startMode, jogando a pessoa no Console.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const ms = require('../../renderer/fork/util/modo-sessao');

function loja() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

test('modo-sessao: sem nada guardado, vale o modo de abertura', () => {
  assert.deepEqual(ms.escolher({ tema: 'console', layout: 'shelf3d' }, null), { tema: 'console', layout: 'shelf3d' });
});

test('modo-sessao: recarga no Desktop volta ao Desktop no layout em uso, mesmo com abertura no Console', () => {
  const s = loja();
  ms.gravar(s, 'padrao', 'recomp-hub');
  assert.deepEqual(ms.escolher({ tema: 'console', layout: 'shelf3d' }, ms.ler(s)), { tema: 'padrao', layout: 'recomp-hub' });
});

test('modo-sessao: recarga no Console volta ao Console', () => {
  const s = loja();
  ms.gravar(s, 'console', 'shelf3d');
  assert.deepEqual(ms.escolher({ tema: 'padrao', layout: 'recomp-hub' }, ms.ler(s)), { tema: 'console', layout: 'shelf3d' });
});

test('modo-sessao: valor estragado ou tema desconhecido cai no modo de abertura', () => {
  const s = loja();
  s.setItem(ms.CHAVE, '{quebrado');
  assert.equal(ms.ler(s), null);
  assert.deepEqual(ms.escolher({ tema: 'console', layout: 'shelf3d' }, { tema: 'xyz', layout: 'recomp-hub' }), { tema: 'console', layout: 'shelf3d' });
});

test('modo-sessao: o manager guarda o modo ao sair da página e o usa no init; o index carrega o módulo antes', () => {
  const man = fs.readFileSync(path.join(root, 'renderer/fork/layouts/manager.js'), 'utf8');
  const ini = man.slice(man.indexOf('function init(initialMode, initialTheme)'));
  assert.match(ini.slice(0, 1500), /FORK_MODO_SESSAO[\s\S]*escolher/, 'init não consulta o modo da sessão');
  assert.match(ini.slice(0, 1500), /pagehide[\s\S]*gravar/, 'init não guarda o modo ao sair da página');
  const html = fs.readFileSync(path.join(root, 'renderer/index.html'), 'utf8');
  const a = html.indexOf('fork/util/modo-sessao.js'), b = html.indexOf('fork/layouts/manager.js');
  assert.ok(a > 0 && a < b, 'index.html não carrega modo-sessao.js antes do manager.js');
});
