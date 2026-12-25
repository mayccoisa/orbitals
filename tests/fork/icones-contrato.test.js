'use strict';
// CONTRATO: tela usada nos dois modos nunca depende de um estilo que só o Desktop carrega (dono, 22/12/2026: ícones
// gigantes na Atividade do Console, no ROG Ally). A medida na tela de verdade é o caso fluxo-con-icones-tamanho.
// Roda também no portão de publicação (scripts/portao-ally.mjs).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const R = path.join(__dirname, '..', '..', 'renderer');
const ler = f => fs.readFileSync(path.join(R, f), 'utf8');
const andar = (dir, ext) => fs.readdirSync(path.join(R, dir), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? andar(`${dir}/${e.name}`, ext) : e.name.endsWith(ext) ? [`${dir}/${e.name}`] : []));
const classes = css => new Set([...css.replace(/\/\*[\s\S]*?\*\/|url\([^)]*\)/g, '').matchAll(/\.([a-zA-Z][\w-]+)/g)].map(m => m[1]));

const soDesktop = f => /^fork\/desktop\/|^fork\/layouts\/desktop-/.test(f);
// Pelo nome, peças do Desktop: a tela só as desenha quando está dentro dele
const NOME_DESKTOP = /^(rcd?-|fkd-)/;
// Telas que só existem no Desktop, e classes sem desenho próprio (só um ajuste do Desktop sobre algo já estilizado)
const TELA_DESKTOP = /^fork\/(desktop|i18n)\/|^fork\/layouts\/recomp-hub\.js$|^fork\/store\/store-desktop\.js$|lojas-rules\.js$/;
const AJUSTE = new Set(['fk-back', 'oa-content', 'fk-cap-day', 'fkdl-tabs', 'today', 'quiet', 'fk-act-web']);

test('ícones: nenhuma tela compartilhada usa classe que só o estilo do Desktop define', () => {
  const css = andar('fork', '.css').concat(fs.readdirSync(R).filter(f => f.endsWith('.css')));
  const desk = new Set(), geral = new Set();
  for (const f of css) for (const c of classes(ler(f))) (soDesktop(f) ? desk : geral).add(c);
  const so = [...desk].filter(c => !geral.has(c) && !NOME_DESKTOP.test(c) && !AJUSTE.has(c));
  const ruins = [];
  for (const f of andar('fork', '.js').filter(x => !TELA_DESKTOP.test(x))) {
    const js = ler(f);
    const usa = so.filter(c => new RegExp(`["'\`\\s]${c}["'\`\\s$]`).test(js));
    if (usa.length) ruins.push(`${f}: ${usa.join(', ')}`);
  }
  assert.deepEqual(ruins, [], 'mova o estilo para um .css da própria tela, carregado nos dois modos');
});

test('barra de rolagem: lista sem estilo próprio usa a do Orbitals, nos dois modos', () => {
  assert.match(ler('fork/fork.css'), /:where\(\.rc-shell, \.fkc, \.fk-modal-backdrop\) ::-webkit-scrollbar \{ width: 8px; height: 8px; \}/);
});

test('ícones: a Atividade carrega o estilo dela junto, antes de aparecer, e abre mesmo se ele falhar', async () => {
  for (const falha of [false, true]) {
    const ordem = [], w = {};
    const doc = { createElement: tag => ({ tag }), head: { appendChild: n => {
      ordem.push(n.href || n.src);
      setTimeout(() => {
        if (n.tag === 'link' && falha) return n.onerror();
        if (n.src === 'fork/activity/dashboard.js') w.FORK_ACTIVITY = { renderInto: () => 'abriu' };
        n.onload();
      }, 1);
    } } };
    new Function('window', 'document', 'console', ler('fork/util/modulos-sob-demanda.js'))(w, doc, { warn() {} });
    assert.equal(await w.FORK_ACTIVITY.renderInto(), 'abriu');
    assert.deepEqual(ordem, ['fork/activity/activity.css', 'fork/activity/apps-usage.js', 'fork/activity/dashboard.js']);
  }
  const css = ler('fork/activity/activity.css');
  for (const c of ['fk-act-ico', 'fk-act-btn-ico', 'fk-act-dev-btn', 'fk-sess-cover', 'fk-retro-pill']) assert.ok(classes(css).has(c), c);
});

test('ícones: ícone sem tamanho em estilo nenhum cai na rede de segurança, que não vence regra nenhuma', () => {
  assert.match(ler('fork/fork.css'), /:where\(svg\[viewBox="0 0 24 24"\]:not\(\[width\]\):not\(\[height\]\)\)\s*\{\s*width:\s*1\.25em;\s*height:\s*1\.25em;/);
  assert.match(ler('index.html'), /href="fork\/fork\.css"/, 'carregado nos dois modos');
});
