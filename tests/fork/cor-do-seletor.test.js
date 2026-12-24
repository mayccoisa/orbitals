// Cor do seletor (docs/COR-DO-SELETOR-PLAN.md): tons, contraste, gravação por perfil e um lugar só para o anel.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('node:vm');
const { createProfiles, RING_COLORS } = require('../../main/fork/profiles.js');

const FORK = path.join(__dirname, '..', '..', 'renderer', 'fork');
const ler = p => fs.readFileSync(path.join(FORK, p), 'utf8');

// carrega o módulo como na tela, com um <html> e um preload de mentira
function abrir({ perfis = { active: 'p1', accounts: [{ id: 'p1' }] }, falha = false } = {}) {
  const chamadas = [], css = {};
  let aviso = null;
  const window = {
    document: { documentElement: { style: { setProperty: (k, v) => { css[k] = v; } } } },
    boxshelf: { fork: {
      profilesList: async () => perfis,
      profilesUpdate: async o => { chamadas.push(o); if (falha) throw new Error('disco cheio'); },
      onProfilesChanged: fn => { aviso = fn; }
    } }
  };
  new Function('window', 'module', ler('util/anel.js'))(window, undefined);
  return { anel: window.FORK_ANEL, chamadas, cor: () => css['--fk-anel-tom'], trocar: l => aviso(l) };
}
const espera = () => new Promise(r => setImmediate(r));

test('cor do seletor: onze tons, Branco é o padrão e o processo principal aceita os mesmos ids', () => {
  const { anel } = abrir();
  assert.equal(anel.TONS.length, 11);
  assert.deepEqual(anel.opcoes()[0], ['branco', 'Branco']);
  assert.equal(anel.cor('branco'), '#FFFFFF');
  assert.equal(anel.PADRAO, 'branco');
  assert.deepEqual([...RING_COLORS], anel.TONS.map(x => x[0]));
});

test('cor do seletor: todo tom tem pelo menos 3:1 contra a faixa escura que o cerca', () => {
  const faixa = ler('util/anel.css').match(/--fk-anel-faixa:[^;]*(#[0-9a-f]{6})/i)[1];
  const lum = h => [1, 3, 5].map(k => parseInt(h.substr(k, 2), 16) / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((a, c, k) => a + c * [0.2126, 0.7152, 0.0722][k], 0);
  for (const [id, , hex] of abrir().anel.TONS) assert.ok((lum(hex) + 0.05) / (lum(faixa) + 0.05) >= 3, id);
});

test('cor do seletor: abre com o tom do perfil ativo e troca junto com o perfil', async () => {
  const contas = [{ id: 'p1', ringColor: 'verde' }, { id: 'p2', ringColor: 'rosa' }, { id: 'p3' }, { id: 'p4', ringColor: 'url(x)' }];
  const s = abrir({ perfis: { active: 'p1', accounts: contas } });
  await espera();
  assert.equal(s.cor(), '#35D46F');
  s.trocar({ active: 'p2', accounts: contas });
  assert.equal(s.cor(), '#FF66B8');
  s.trocar({ active: 'p3', accounts: contas });
  assert.equal(s.cor(), '#FFFFFF');
  s.trocar({ active: 'p4', accounts: contas });
  assert.equal(s.cor(), '#FFFFFF', 'valor desconhecido vira Branco');
});

test('cor do seletor: a prévia muda a tela sem gravar, cancelar devolve e confirmar grava no perfil ativo', async () => {
  const s = abrir({ perfis: { active: 'p2', accounts: [{ id: 'p1' }, { id: 'p2', ringColor: 'azul' }] } });
  await espera();
  s.anel.experimentar('turquesa');
  assert.equal(s.cor(), '#1FD6C6');
  assert.equal(s.anel.atual(), 'azul');
  s.trocar({ active: 'p2', accounts: [{ id: 'p2', ringColor: 'azul' }] });
  assert.equal(s.cor(), '#1FD6C6', 'aviso de perfil no meio da prévia não apaga a prévia');
  s.anel.desfazer();
  assert.equal(s.cor(), '#6C8CFF');
  assert.deepEqual(s.chamadas, []);
  await s.anel.salvar('dourado');
  assert.deepEqual(s.chamadas, [{ id: 'p2', ringColor: 'dourado' }]);
  assert.equal(s.cor(), '#FFC72E');
});

test('cor do seletor: se não der para gravar, a cor anterior volta e o erro chega à tela', async () => {
  const s = abrir({ falha: true, perfis: { active: 'p1', accounts: [{ id: 'p1', ringColor: 'lima' }] } });
  await espera();
  await assert.rejects(s.anel.salvar('roxo'), /disco cheio/);
  assert.equal(s.anel.atual(), 'lima');
  assert.equal(s.cor(), '#B5E61D');
});

test('profiles: a cor do seletor é de cada conta, sobrevive a reabrir e recusa valor de fora da lista', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-anel-'));
  try {
    const p = createProfiles({ dataDir: dir });
    const p2 = await p.add({ name: 'Ana' });
    await p.update('p1', { ringColor: 'turquesa' });
    await p.update(p2.id, { ringColor: 'rosa' });
    await p.update('p1', { ringColor: 'red; } body { display: none' });
    await p.update('p1', { name: 'Novo nome', ringColor: undefined });
    await p.flush();
    const l = await createProfiles({ dataDir: dir }).list();
    assert.deepEqual(l.accounts.map(a => a.ringColor), ['turquesa', 'rosa']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('profiles: disco que recusa a gravação devolve erro e mantém a cor de antes', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-anel-'));
  try {
    const p = createProfiles({ dataDir: dir });
    await p.update('p1', { ringColor: 'verde' });
    await p.flush();
    fs.rmSync(p.file);
    fs.mkdirSync(path.join(p.file, 'ocupado'), { recursive: true }); // uma pasta no lugar do arquivo
    await assert.rejects(p.update('p1', { ringColor: 'rosa' }), /não foi gravada/);
    assert.equal((await p.list()).accounts[0].ringColor, 'verde');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('profiles: só a cor mudou é dito a quem ouve, para a tela não ser remontada no meio da escolha', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-anel-'));
  try {
    const avisos = [];
    const p = createProfiles({ dataDir: dir, onChanged: (v, info) => avisos.push(info.soCor) });
    await p.load();
    avisos.length = 0;
    await p.update('p1', { ringColor: 'verde', name: undefined });
    await p.update('p1', { ringColor: 'azul', name: 'Outro' });
    await p.update('p1', { name: 'Terceiro' });
    await p.flush();
    assert.deepEqual(avisos, [true, false, false]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('profiles: a cor do perfil ativo sai na hora para o Guia e acompanha a troca de perfil', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-anel-'));
  try {
    const p = createProfiles({ dataDir: dir });
    assert.equal(p.ringColor(), '', 'antes de carregar, o padrão');
    await p.update('p1', { ringColor: 'verde' });
    assert.equal(p.ringColor(), 'verde');
    const outro = await p.add({ name: 'Outro' });
    await p.switchTo(outro.id);
    assert.equal(p.ringColor(), '', 'perfil sem cor escolhida volta ao padrão');
    await p.flush();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('Guia: o aviso de abrir pinta o anel com a cor do perfil, e id desconhecido vira branco', () => {
  const html = fs.readFileSync(path.join(FORK, '..', 'home.html'), 'utf8');
  assert.ok(html.indexOf('fork/util/anel.js') > 0 && html.indexOf('fork/util/anel.js') < html.indexOf('src="home.js"'));
  let abrir = null;
  const pintou = [];
  const window = { home: { onOpen: f => { abrir = f; } }, document: { documentElement: { style: { setProperty: (k, v) => pintou.push(`${k}=${v}`) } } } };
  vm.runInNewContext(ler('util/anel.js'), { window, console });
  for (const d of [{ ringColor: 'turquesa' }, { ringColor: 'red;}' }, {}, undefined]) abrir(d);
  assert.deepEqual(pintou, ['#1FD6C6', '#FFFFFF', '#FFFFFF', '#FFFFFF'].map(c => `--fk-anel-tom=${c}`));
});

test('cor do seletor: nenhum arquivo do fork desenha anel de foco com cor própria', () => {
  // Fica fora o visual do item escolhido, que continua creme (D3).
  const achados = [];
  const olhar = (arquivo, texto) => {
    for (const m of texto.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!/:focus|pad-focus|fx-focus|is-focus|\.sel\b/.test(m[1])) continue;
      if (/:hover/.test(m[1]) && /\.primary/.test(m[1])) continue; // .fk-mc .primary: contorno do botão principal, não do foco
      if (/outline\s*:\s*[\d.]+px\s+solid\s+(#|white|rgba?\(|var\(--(?!fk-anel))/.test(m[2])) achados.push(`${arquivo}: ${m[1].trim().slice(-70)}`);
    }
  };
  (function andar(d) {
    for (const e of fs.readdirSync(path.join(FORK, d), { withFileTypes: true })) {
      const rel = d ? `${d}/${e.name}` : e.name;
      if (e.isDirectory()) andar(rel);
      else if (/\.(css|js)$/.test(rel) && !rel.startsWith('i18n/')) olhar(rel, ler(rel));
    }
  })('');
  assert.deepEqual(achados, []);
});
