// [FORK] Botão "Criar atalhos" das Configurações (docs/APP-INSTALADO-PLAN.md, fatia 1).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { shortcutsState, createShortcuts, startMenuDir } = require('../../main/fork/desktop-shortcut');

function sandbox() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-sc-'));
  const exe = path.join(root, 'app', 'Orbitals Game.exe');
  fs.mkdirSync(path.dirname(exe), { recursive: true });
  fs.writeFileSync(exe, 'x');
  const desktopDir = path.join(root, 'Desktop');
  fs.mkdirSync(desktopDir);
  const menuDir = path.join(root, 'Start Menu', 'Programs'); // não existe ainda: o módulo cria
  const calls = [];
  const writeShortcutLink = (p, op, o) => { calls.push({ p, op, o }); fs.writeFileSync(p, 'lnk'); return true; };
  const base = { platform: 'win32', isPackaged: true, isolatedTest: false, portableExe: '', execPath: exe, desktopDir, startMenuDir: menuDir };
  return { root, exe, desktopDir, menuDir, calls, writeShortcutLink, base, done: () => fs.rmSync(root, { recursive: true, force: true }) };
}

test('atalhos: pelo código (não empacotado) não ficam disponíveis e não criam nada', async () => {
  const s = sandbox();
  try {
    const st = await shortcutsState({ ...s.base, isPackaged: false });
    assert.strictEqual(st.available, false);
    assert.strictEqual(st.reason, 'dev');
    const r = await createShortcuts({ ...s.base, isPackaged: false, writeShortcutLink: s.writeShortcutLink });
    assert.strictEqual(r.ok, false);
    assert.match(r.msg, /app instalado/);
    assert.strictEqual(s.calls.length, 0);
  } finally { s.done(); }
});

test('atalhos: fora do Windows e no ambiente isolado de teste não ficam disponíveis', async () => {
  const s = sandbox();
  try {
    assert.strictEqual((await shortcutsState({ ...s.base, platform: 'linux' })).reason, 'platform');
    assert.strictEqual((await shortcutsState({ ...s.base, isolatedTest: true })).reason, 'test');
    assert.strictEqual((await shortcutsState({ ...s.base, execPath: path.join(s.root, 'sumiu.exe') })).reason, 'no-target');
  } finally { s.done(); }
});

test('atalhos: empacotado cria na Área de Trabalho e no Menu Iniciar, apontando para o próprio exe', async () => {
  const s = sandbox();
  try {
    assert.deepStrictEqual((await shortcutsState(s.base)).has, { desktop: false, startMenu: false });
    const r = await createShortcuts({ ...s.base, writeShortcutLink: s.writeShortcutLink });
    assert.strictEqual(r.ok, true);
    assert.deepStrictEqual(r.created, { desktop: true, startMenu: true });
    assert.match(r.msg, /Área de Trabalho e no Menu Iniciar/);
    assert.deepStrictEqual(s.calls.map(c => c.p), [path.join(s.desktopDir, 'Orbitals Game.lnk'), path.join(s.menuDir, 'Orbitals Game.lnk')]);
    for (const c of s.calls) {
      assert.strictEqual(c.op, 'create'); // sobrescreve um atalho antigo do electron.exe
      assert.strictEqual(c.o.target, s.exe);
      assert.strictEqual(c.o.icon, s.exe);
      assert.strictEqual(c.o.cwd, path.dirname(s.exe));
    }
    assert.deepStrictEqual((await shortcutsState(s.base)).has, { desktop: true, startMenu: true });
  } finally { s.done(); }
});

test('atalhos: o portátil aponta para o exe de fora, não para a cópia descompactada no TEMP', async () => {
  const s = sandbox();
  try {
    const portable = path.join(s.root, 'OrbitalsGame.exe');
    fs.writeFileSync(portable, 'x');
    const r = await createShortcuts({ ...s.base, portableExe: portable, writeShortcutLink: s.writeShortcutLink });
    assert.strictEqual(r.ok, true);
    assert.ok(s.calls.every(c => c.o.target === portable));
  } finally { s.done(); }
});

test('atalhos: falha num lugar não impede o outro e a mensagem diz qual deu certo', async () => {
  const s = sandbox();
  const logs = [];
  try {
    const flaky = (p, op, o) => { if (p.startsWith(s.menuDir)) throw new Error('acesso negado'); return s.writeShortcutLink(p, op, o); };
    const r = await createShortcuts({ ...s.base, writeShortcutLink: flaky, log: (...a) => logs.push(a.join(' ')) });
    assert.strictEqual(r.ok, true);
    assert.deepStrictEqual(r.created, { desktop: true, startMenu: false });
    assert.match(r.msg, /Menu Iniciar não deu certo/);
    assert.ok(logs.some(l => /acesso negado/.test(l)), 'o erro vai para o log');

    const none = await createShortcuts({ ...s.base, writeShortcutLink: () => false });
    assert.strictEqual(none.ok, false);
    assert.match(none.msg, /Não deu para criar/);
  } finally { s.done(); }
});

test('atalhos: o Menu Iniciar vem do APPDATA, sem caminho fixo', () => {
  assert.strictEqual(startMenuDir({ APPDATA: 'C:\\X\\Roaming' }), path.join('C:\\X\\Roaming', 'Microsoft', 'Windows', 'Start Menu', 'Programs'));
  assert.strictEqual(startMenuDir({}), '');
});
