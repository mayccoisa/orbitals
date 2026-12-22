'use strict';
// O portão do ROG Ally barra de verdade, e as duas publicações passam por ele antes de gravar qualquer coisa.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');

test('portão do Ally: passa só com tudo verde; falha, pulado, pendente, teste apagado ou arquivo sumido barram', async t => {
  const { rodar } = await import('../../scripts/portao-ally.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-portao-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const casos = {
    bom: ["t('a',()=>{});", true], falha: ["t('a',()=>{throw new Error('x')});", false], pulado: ["t('a',()=>{});t('b',{skip:true},()=>{});", false],
    pendente: ["t('a',()=>{});t('b',{todo:true},()=>{});", false], vazio: ['', false]
  };
  for (const [nome, [corpo, esperado]] of Object.entries(casos)) {
    fs.writeFileSync(path.join(dir, `${nome}.test.js`), `const t=require('node:test');${corpo}`);
    assert.equal(rodar({ [`${nome}.test.js`]: nome === 'vazio' ? 2 : 1 }, dir), esperado, nome); // (arquivo vazio conta 1 no Node)
  }
  assert.equal(rodar({ 'bom.test.js': 2 }, dir), false, 'menos testes que o mínimo');
  assert.equal(rodar({ 'sumiu.test.js': 1 }, dir), false);
});

test('portão do Ally: estável e Nightling param antes de gravar, commitar ou enviar quando ele barra', () => {
  const Module = require('node:module');
  const feito = [];
  const load = Module._load;
  Module._load = function (req, ...r) {
    if (!/^(node:)?child_process$/.test(req)) return load.call(this, req, ...r);
    return { ...load.call(this, req, ...r), execFileSync: (f, a = []) => {
      const cmd = [path.basename(String(f)), ...a].join(' ');
      feito.push(cmd);
      if (/portao-ally/.test(cmd)) throw new Error('barrado');
      // sem o portão, a publicação para aqui: o teste nunca chega perto de um commit ou envio de verdade
      if (!/rev-parse|git fetch| tag$|--version/.test(cmd)) throw new Error('passou sem o portão: ' + cmd);
      if (/rev-parse/.test(cmd)) return 'nightling\n';
      if (/ tag$/.test(cmd)) return 'v1.38.0\n';
      return '';
    } };
  };
  const alvo = require.resolve('../../scripts/fork-release');
  const arqs = ['package.json', 'CHANGELOG.md', 'CHANGELOG.en.md'].map(f => path.join(ROOT, f));
  const antes = arqs.map(f => fs.readFileSync(f, 'utf8'));
  try {
    delete require.cache[alvo];
    const rel = require(alvo);
    for (const publicar of [() => rel.publishRelease({ targetVersion: '99.0.0' }), () => rel.nightlingRelease({})]) {
      feito.length = 0;
      assert.throws(publicar, /Ally/);
      assert.ok(feito.some(c => /portao-ally/.test(c)));
      assert.deepEqual(feito.filter(c => /commit|push|git add|tag -a|release create/.test(c)), []);
    }
    assert.deepEqual(arqs.map(f => fs.readFileSync(f, 'utf8')), antes);
  } finally {
    Module._load = load; delete require.cache[alvo];
    arqs.forEach((f, i) => { if (fs.readFileSync(f, 'utf8') !== antes[i]) fs.writeFileSync(f, antes[i]); });
  }
});
