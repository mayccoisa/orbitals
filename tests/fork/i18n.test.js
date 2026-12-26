'use strict';
// [FORK] Idioma (docs/MEGA-ATUALIZACAO-PLAN.md M4): núcleo renderer/fork/util/i18n.js, detecção main/fork/idioma.js e a régua
// de tradução faltando. A régua varre renderer/ atrás de t('...'), t("..."), t(`...`) e t({ one: '...', other: '...' }) literais
// e exige cada texto em todo dicionário registrado (menos pt, que é a própria chave). t() com variável é raro: entra em VARIAVEIS.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
const CORE = fs.readFileSync(path.join(ROOT, 'renderer', 'fork', 'util', 'i18n.js'), 'utf8');
const idioma = require(path.join(ROOT, 'main', 'fork', 'idioma.js'));

// Chamadas t(<variável>) conhecidas, com o motivo. Vazio hoje.
const VARIAVEIS = {
  // Erro que o main devolve em pt (image-search.js); sem chave no dicionário, t() mostra o pt como veio.
  'renderer/fork/desktop/desktop-cover-search.js: t(String(r.error))': 'erro do main da busca de imagem',
};

function boot(lang, dicts = {}) {
  const writes = [];
  const win = { boxshelf: { lang, langReload() {} }, FORK_I18N_DICT: dicts };
  const ctx = { window: win, document: { readyState: 'loading', write: s => writes.push(s), documentElement: {} }, sessionStorage: { setItem() {} }, location: { reload() {} } };
  vm.runInNewContext(CORE, ctx);
  return { I: win.FORK_I18N, writes, html: ctx.document.documentElement };
}

function andar(d) {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'vendor' || e.name === 'i18n' ? [] : andar(path.join(d, e.name))) : [path.join(d, e.name)]);
}
const unq = (q, s) => q === "'" ? s.replace(/\\'/g, "'") : q === '"' ? s.replace(/\\"/g, '"') : s;
function chaves() {
  const out = new Map(), variaveis = [];
  for (const f of andar(path.join(ROOT, 'renderer')).filter(f => f.endsWith('.js'))) {
    const src = fs.readFileSync(f, 'utf8'), rel = path.relative(ROOT, f).split(path.sep).join('/');
    if (!src.includes('FORK_I18N') || rel.endsWith('util/i18n.js')) continue; // só quem usa o t() do núcleo
    const add = k => { if (!out.has(k)) out.set(k, rel); };
    for (const m of src.matchAll(/(?<![\w.$])t\(\s*(?:'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\$]|\\.)*)`|\{\s*one:\s*'((?:[^'\\]|\\.)*)',\s*other:\s*'((?:[^'\\]|\\.)*)'\s*\}|([^)\s]))/g)) {
      if (m[1] != null) add(unq("'", m[1])); else if (m[2] != null) add(unq('"', m[2])); else if (m[3] != null) add(m[3]);
      else if (m[4] != null) { add(unq("'", m[4])); add(unq("'", m[5])); }
      else if (!/^(k|key)$/.test(src.slice(m.index + 2, m.index + 5).replace(/\W.*/, ''))) variaveis.push(`${rel}: ${src.slice(m.index, m.index + 40).split('\n')[0]}`);
    }
  }
  return { out, variaveis };
}

test('núcleo: pt devolve a própria chave e preenche parâmetros', () => {
  const { I, writes } = boot('pt');
  assert.strictEqual(I.current(), 'pt');
  assert.strictEqual(I.t('Mostrar não instalados'), 'Mostrar não instalados');
  assert.strictEqual(I.t('{n} de {total} instalados', { n: 3, total: 9 }), '3 de 9 instalados');
  assert.strictEqual(I.t('Sem {x}', {}), 'Sem {x}');
  assert.deepStrictEqual(writes, [], 'pt não carrega dicionário');
});

test('núcleo: plural escolhe a forma pelo n e traduz cada forma', () => {
  const { I } = boot('en', { en: { '1 jogo': '1 game', '{n} jogos': '{n} games' } });
  const P = { one: '1 jogo', other: '{n} jogos' };
  assert.strictEqual(I.t(P, { n: 1 }), '1 game');
  assert.strictEqual(I.t(P, { n: 0 }), '0 games');
  assert.strictEqual(I.t(P, { n: 5 }), '5 games');
  assert.strictEqual(boot('pt').I.t(P, { n: 5 }), '5 jogos');
});

test('núcleo: en com dicionário traduz e cai na chave pt quando falta o texto', () => {
  const { I, writes, html } = boot('en', { en: { 'Início': 'Home' } });
  assert.strictEqual(I.current(), 'en');
  assert.strictEqual(I.t('Início'), 'Home');
  assert.strictEqual(I.t('Texto novo'), 'Texto novo');
  assert.strictEqual(html.lang, 'en');
  assert.deepStrictEqual(writes, [], 'dicionário já presente não é carregado de novo');
});

test('núcleo: en sem dicionário pede o arquivo e, se não vier, fica em pt', () => {
  const { I, writes } = boot('en');
  assert.strictEqual(writes.length, 1);
  assert.match(writes[0], /fork\/i18n\/en\.js/);
  assert.strictEqual(I.current(), 'pt');
  assert.strictEqual(I.t('Início'), 'Início');
});

test('núcleo: idioma sem registro (fr) ou vazio cai em pt', () => {
  for (const l of ['fr', '', undefined]) {
    const { I, writes } = boot(l);
    assert.strictEqual(I.current(), 'pt');
    assert.deepStrictEqual(writes, []);
  }
});

test('detecção: pt-* abre em pt, qualquer outro em en', () => {
  for (const x of ['pt-BR', 'pt-PT', 'pt', 'PT_br']) assert.strictEqual(idioma.detectar([x]), 'pt', x);
  for (const x of ['en-US', 'es-ES', 'fr-FR', 'ja-JP']) assert.strictEqual(idioma.detectar([x]), 'en', x);
  assert.strictEqual(idioma.detectar([]), 'en');
  assert.strictEqual(idioma.detectar(['pt-BR', 'en-US']), 'pt', 'vale o primeiro da lista do Windows');
  const app = l => ({ commandLine: { hasSwitch: () => false }, getPreferredSystemLanguages: () => l });
  assert.strictEqual(idioma.doSistema(app(['pt-BR'])), 'pt');
  assert.strictEqual(idioma.doSistema(app(['de-DE'])), 'en');
  assert.strictEqual(idioma.doSistema({ commandLine: { hasSwitch: () => true, getSwitchValue: () => 'en-US' }, getPreferredSystemLanguages: () => ['pt-BR'] }), 'en', '--lang manda');
});

test('registro do renderer e SUPORTADOS do main são a mesma lista, e cada idioma tem dicionário', () => {
  const ids = [...boot('pt').I.langs()].map(l => l.id);
  assert.deepStrictEqual(ids, idioma.SUPORTADOS);
  for (const id of ids.filter(x => x !== 'pt')) assert.ok(fs.existsSync(path.join(ROOT, 'renderer', 'fork', 'i18n', id + '.js')), `falta renderer/fork/i18n/${id}.js`);
});

test('régua: todo t() literal tem tradução em cada dicionário registrado', () => {
  const { out, variaveis } = chaves();
  assert.ok(out.size > 30, `poucas chaves achadas (${out.size}): a varredura quebrou?`);
  const ids = [...boot('pt').I.langs()].map(l => l.id).filter(x => x !== 'pt');
  for (const id of ids) {
    const w = { FORK_I18N_DICT: {} };
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'renderer', 'fork', 'i18n', id + '.js'), 'utf8'), { window: w });
    const dir = path.join(ROOT, 'renderer', 'fork', 'i18n', id);
    if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js'))) vm.runInNewContext(fs.readFileSync(path.join(dir, f), 'utf8'), { window: w });
    const d = w.FORK_I18N_DICT[id] || {};
    const faltam = [...out].filter(([k]) => typeof d[k] !== 'string' || !d[k].trim()).map(([k, f]) => `${f}: ${k}`);
    assert.deepStrictEqual(faltam, [], `${id}: ${faltam.length} texto(s) sem tradução`);
  }
  const novas = variaveis.filter(v => !Object.keys(VARIAVEIS).some(k => v.startsWith(k)));
  assert.deepStrictEqual(novas, [], 't() com variável: traduza com literal ou registre em VARIAVEIS com o motivo');
});

// [FORK] Régua do main (M4, lote 2c): o mesmo padrão de t() literal em main.js e main/**, contra main/fork/i18n/en.js.
// Também prova o t() do main: pt devolve a chave, en traduz e cai no pt quando falta, plural escolhe pelo n.
test('régua do main: todo t() literal de main.js e main/** tem tradução em main/fork/i18n/en.js', () => {
  const en = require(path.join(ROOT, 'main', 'fork', 'i18n', 'en.js'));
  const andarMain = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'i18n' ? [] : andarMain(path.join(d, e.name))) : [path.join(d, e.name)]);
  const faltando = [];
  for (const f of [path.join(ROOT, 'main.js'), ...andarMain(path.join(ROOT, 'main')).filter(f => f.endsWith('.js'))]) {
    const src = fs.readFileSync(f, 'utf8'), rel = path.relative(ROOT, f).split(path.sep).join('/');
    if (!/require\('\.\/(main\/fork\/)?i18n'\)/.test(src)) continue;
    const ver = k => { if (!Object.prototype.hasOwnProperty.call(en, k)) faltando.push(`${rel}: ${k}`); };
    for (const m of src.matchAll(/(?<![\w.$])t\(\s*(?:'((?:[^'\\\n]|\\.)*)'|\{\s*one:\s*'((?:[^'\\]|\\.)*)',\s*other:\s*'((?:[^'\\]|\\.)*)'\s*\})/g)) {
      if (m[1] != null) ver(unq("'", m[1])); else { ver(unq("'", m[2])); ver(unq("'", m[3])); }
    }
  }
  assert.deepStrictEqual(faltando, [], 'texto do main sem inglês');
  const i18n = require(path.join(ROOT, 'main', 'fork', 'i18n.js'));
  const cfg = { ui: { language: 'pt' } };
  i18n.configurar(() => cfg);
  assert.strictEqual(i18n.t('Escolher uma capa'), 'Escolher uma capa');
  cfg.ui.language = 'en';
  assert.strictEqual(i18n.t('Escolher uma capa'), en['Escolher uma capa']);
  assert.strictEqual(i18n.t('Texto que ninguém traduziu {x}', { x: 1 }), 'Texto que ninguém traduziu 1');
  assert.strictEqual(i18n.t({ one: 'Jogo novo nas suas pastas', other: '{n} jogos novos nas suas pastas' }, { n: 3 }), '3 new games in your folders');
  i18n.configurar(null);
});

// S1 (revisão de 06/12/2026): set() mudava c.ui.language em memória antes do await saveConfig; se gravar falhasse, a
// config da tela ficava com o idioma novo sem estar no disco e a promise rejeitava sem tratamento.
test('set: grava uma cópia e só aplica o idioma na config da tela depois de salvar', async () => {
  const c = { ui: { language: 'pt' } };
  let saved = null, reloads = 0;
  const win = { saveConfig: async cfg => { saved = cfg; assert.equal(c.ui.language, 'pt', 'não mexe na config da tela antes de gravar'); } };
  const r = await bootSet(c, win, () => reloads++).set('en');
  assert.equal(r, true);
  assert.equal(saved.ui.language, 'en');
  assert.notEqual(saved, c, 'grava uma cópia');
  assert.equal(c.ui.language, 'en', 'aplica depois de salvar');
  assert.equal(reloads, 1);
});

test('set: erro ao salvar vira log, não rejeita e não muda a config da tela', async () => {
  const c = { ui: { language: 'pt' } };
  const logs = [];
  let reloads = 0;
  const I = bootSet(c, { saveConfig: async () => { throw new Error('disco cheio'); } }, () => reloads++, logs);
  const r = await I.set('en');
  assert.equal(r, false);
  assert.equal(c.ui.language, 'pt');
  assert.equal(reloads, 0);
  assert.ok(logs.some(l => /disco cheio/.test(l)), 'o erro vai para o log');
});

function bootSet(c, api, onReload, logs = []) {
  const win = { boxshelf: { lang: 'pt', langReload: onReload, saveConfig: api.saveConfig }, FORK_I18N_DICT: { en: {} }, BS_FORK_BRIDGE: { getConfig: () => c } };
  const ctx = { window: win, document: { readyState: 'complete', write() {}, documentElement: {} }, console: { warn: (...a) => logs.push(a.join(' ')), error: (...a) => logs.push(a.join(' ')), log() {} } };
  vm.runInNewContext(CORE, ctx);
  return win.FORK_I18N;
}

// Conferência em inglês (06/12/2026): a prateleira dos jogos locais aparecia como "Jogos Locais" no Console em inglês.
test('main: o nome da prateleira local segue o idioma', async () => {
  const os = require('node:os');
  const i18n = require(path.join(ROOT, 'main', 'fork', 'i18n.js'));
  const pm = require(path.join(ROOT, 'main', 'fork', 'platform-meta.js'));
  const cfg = { ui: { language: 'en' } };
  i18n.configurar(() => cfg);
  try {
    pm.init(fs.mkdtempSync(path.join(os.tmpdir(), 'fk-pm-')));
    assert.equal((await pm.getAll()).meta.local.name, 'Local Games');
    cfg.ui.language = 'pt';
    assert.equal((await pm.getAll()).meta.local.name, 'Jogos Locais');
    const idx = fs.readFileSync(path.join(ROOT, 'main', 'fork', 'index.js'), 'utf8');
    assert.ok(/t\('Jogos Locais'\)/.test(idx), 'o rótulo da origem local no index.js passa pelo t()');
  } finally { i18n.configurar(null); }
});

// Conferência em inglês (06/12/2026): os atalhos do fork no menu rápido da prateleira (renderer/app.js, gancho [FORK])
// apareciam em português. São texto do fork, então passam pelo t() do núcleo; o texto do upstream ao redor fica como está.
test('menu rápido da prateleira: os atalhos do fork passam pelo t()', () => {
  const src = fs.readFileSync(path.join(ROOT, 'renderer', 'app.js'), 'utf8');
  const line = src.split('\n').find(l => l.includes('id:"fkact"'));
  assert.ok(line, 'achou o gancho dos atalhos do fork');
  const crus = [...line.matchAll(/(?:lbl:|=>|:)\s*"([^"]*[À-ú][^"]*|Layouts|Prateleira 3D)"/g)].map(m => m[1]);
  assert.deepEqual(crus, [], 'texto do fork sem t()');
  assert.ok(/FORK_I18N/.test(line), 'usa o t() do núcleo');
});

test('nome das prateleiras do app (Jogos Locais e Recompilações) sai em inglês; o que a pessoa editou fica', () => {
  const fonte = require('fs').readFileSync(require('path').join(__dirname, '../../main/fork/platform-meta.js'), 'utf8');
  const en = require('../../main/fork/i18n/en.js');
  for (const [id, nome] of [['local', 'Jogos Locais'], ['recomp', 'Recompilações']]) {
    assert.match(fonte, new RegExp(`id === '${id}' && !\\(overrides\\[id\\] && overrides\\[id\\]\\.name\\)\\) merged\\.name = t\\('${nome}'\\)`));
    assert.ok((en.en || en)[nome], `${nome} sem inglês`);
  }
});
