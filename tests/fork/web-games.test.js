'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createWebGames, cleanUrl, nameFromUrl, FILE } = require('../../main/fork/web-games');
const launcherArgs = s => { const out = []; s.replace(/"([^"]*)"|(\S+)/g, (_m, a, b) => out.push(a !== undefined ? a : b)); return out; };

const SEGREDO = 'https://play.meu-jogo.com/p/convite.secreto?lang=pt';
const pasta = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'web-jogos-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };

test('endereço: só https de um site, sem usuário e senha', () => {
  assert.equal(cleanUrl(' play.exemplo.com/a '), 'https://play.exemplo.com/a');
  assert.equal(cleanUrl(SEGREDO), SEGREDO, 'convite passa inteiro');
  assert.equal(cleanUrl('exemplo.com:8443/x'), 'https://exemplo.com:8443/x');
  for (const ruim of ['', 'http://exemplo.com', 'file:///C:/Windows/System32/calc.exe', 'javascript:alert(1)', 'data:text/html,x', 'steam://run/1', 'bsfile://local/x',
    'https://u:s@exemplo.com', 'https://localhost/x', 'https://exemplo.com/ --no-sandbox', 'https://exemplo.com/\n--x', 'C:\\jogo.exe', 'https://', 'a'.repeat(3000) + '.com', null, {}])
    assert.equal(cleanUrl(ruim), '', String(ruim).slice(0, 40));
  assert.equal(cleanUrl('http://127.0.0.1:81/x'), '', 'página local só no roteiro de teste');
  assert.equal(cleanUrl('http://127.0.0.1:81/x', { local: true }), 'http://127.0.0.1:81/x');
  assert.equal(cleanUrl('http://127.0.0.1.mal.com/x', { local: true }), '');
});

test('nome provisório vem só do site, nunca do convite', () => {
  assert.equal(nameFromUrl(SEGREDO), 'Meu Jogo');
  assert.equal(nameFromUrl('https://www.exemplo.com.br/'), 'Exemplo');
  assert.equal(nameFromUrl('https://play.app/'), 'Play');
});

test('adicionar, repetir, renomear, reabrir e remover', async t => {
  const dataDir = pasta(t); let avisos = 0;
  const novo = () => createWebGames({ dataDir, exe: 'C:\\Orbitals\\Orbitals Game.exe', profileId: () => 'p1', onChanged: () => { avisos++; } });
  const w = novo(); await w.load();
  const a = await w.add({ url: SEGREDO });
  assert.ok(a.ok); assert.equal(a.title, 'Meu Jogo');
  assert.equal((await w.add({ url: SEGREDO })).error, 'dup');
  assert.equal((await w.add({ url: 'http://x.com' })).error, 'url');
  assert.ok((await w.update({ id: a.id, title: '  Outro\nnome ' })).ok);
  assert.equal((await w.update({ id: a.id, url: 'file:///x' })).error, 'url');
  assert.equal((await w.update({ id: 'web-nada', title: 'x' })).error, 'id');
  const b = await w.add({ url: 'https://outro.com/' });
  assert.deepEqual(await w.update({ id: b.id, url: SEGREDO }), { ok: false, error: 'dup', id: a.id, title: 'Outro nome' }, 'trocar para um endereço que já existe');
  assert.ok((await w.update({ id: b.id, url: 'https://novo.com/' })).ok); await w.remove(b.id);
  const de = novo(); assert.equal(await de.load(), 1);
  assert.equal(de.find(a.id).title, 'Outro nome'); assert.equal(de.find(a.id).url, SEGREDO);
  assert.ok((await de.remove(a.id)).ok); assert.equal(await novo().load(), 0);
  assert.equal(avisos, 6);
});

test('a linha de comando leva o id e o perfil, nunca o endereço, e resiste a valor hostil', async t => {
  const dataDir = pasta(t);
  const w = createWebGames({ dataDir, exe: 'C:\\O\\Orbitals Game.exe', exeArgs: ['C:\\com espaço\\orbitals'], profileId: () => 'p1" --no-sandbox "' });
  await w.load(); const { id } = await w.add({ url: SEGREDO, title: 'X" --no-sandbox' });
  const [e] = w.entries();
  assert.deepEqual(launcherArgs(e.args), ['C:\\com espaço\\orbitals', `--web-game=${id}`, '--web-profile=default']);
  assert.ok(!JSON.stringify(e).includes('convite')); assert.equal(e.source, 'web');
});

test('colar: vazio, texto que não é endereço, jogo novo e troca do endereço', async t => {
  const dataDir = pasta(t); let copiado = '  ';
  const w = createWebGames({ dataDir, exe: 'x', readClipboard: () => copiado }); await w.load();
  assert.deepEqual(await w.paste(''), { ok: false, error: 'empty' });
  copiado = 'minha senha é 123'; assert.deepEqual(await w.paste(''), { ok: false, error: 'url' });
  copiado = SEGREDO + '\r\n'; const a = await w.paste(''); assert.ok(a.ok); assert.equal(w.count(), 1);
  assert.ok(!JSON.stringify(a).includes('convite'), 'a tela recebe só o nome');
  copiado = 'https://novo.com/x'; assert.ok((await w.paste(a.id)).ok); assert.equal(w.find(a.id).url, 'https://novo.com/x'); assert.equal(w.find(a.id).title, 'Meu Jogo');
});

test('arquivo mexido à mão não quebra nem deixa passar endereço ruim', async t => {
  const dataDir = pasta(t), id = 'web-0123456789abcdef';
  fs.writeFileSync(path.join(dataDir, FILE), JSON.stringify({ games: [null, { id, url: 'file:///C:/x' }, { id: '../x', url: 'https://a.com' }, { id, url: 'https://a.com/' }, { id, url: 'https://b.com/' }] }));
  const w = createWebGames({ dataDir, exe: 'x' });
  assert.equal(await w.load(), 1); assert.equal(w.find(id).url, 'https://a.com/');
  fs.writeFileSync(path.join(dataDir, FILE), '{quebrado');
  assert.equal(await createWebGames({ dataDir, exe: 'x' }).load(), 0);
});

test('disco recusou: a lista na memória não muda', async t => {
  const dataDir = pasta(t); const logs = [];
  const w = createWebGames({ dataDir: path.join(dataDir, 'arquivo'), exe: 'x', log: (...a) => logs.push(a.join(' ')) });
  fs.writeFileSync(path.join(dataDir, 'arquivo'), 'não é pasta');
  await assert.rejects(w.add({ url: SEGREDO })); assert.equal(w.count(), 0);
  assert.ok(!logs.join(' ').includes('convite'), 'o endereço não vai para o log');
});

test('janela do jogo: só abre com id válido e só libera o que um jogo usa', () => {
  const h = require('../../main/fork/web-game-host');
  assert.equal(h.wanted(['x', '--web-game=../../x']), null);
  assert.equal(h.wanted(['x']), null);
  assert.deepEqual(h.wanted(['x', '--web-game=web-0123456789abcdef', '--web-profile=../p']), { id: 'web-0123456789abcdef', profile: 'default' });
  for (const p of ['media', 'geolocation', 'notifications', 'openExternal', 'clipboard-read', 'hid', 'usb', 'serial']) assert.ok(!h.ALLOWED.has(p), p);
  assert.ok(!decodeURIComponent(h.notice('<script>x</script>')).includes('<script>'));
});

test('trocar de perfil com a Biblioteca já montada: o próximo Jogar usa o login do perfil novo', async t => {
  let perfil = 'p1'; const w = createWebGames({ dataDir: pasta(t), exe: 'x', profileId: () => perfil });
  const { id } = await w.add({ url: SEGREDO });
  assert.match(w.entries()[0].args, /--web-profile=p1$/);
  perfil = 'p2'; assert.match(w.argsFor(id), /--web-profile=p2$/); assert.equal(w.argsFor('web-nada'), '');
});

test('adicionar logo na abertura espera a leitura, e uma lista estragada vira cópia', async t => {
  const dataDir = pasta(t), arq = path.join(dataDir, FILE);
  const a = createWebGames({ dataDir, exe: 'x' }); await a.add({ url: 'https://antigo.com/' });
  const b = createWebGames({ dataDir, exe: 'x' }); b.load(); await b.add({ url: 'https://novo.com/' });
  assert.equal(b.count(), 2, 'o jogo antigo continua na lista');
  fs.writeFileSync(arq, '{"games":[{"url":"https://meio'); const log = [];
  const c = createWebGames({ dataDir, exe: 'x', log: (...x) => log.push(x.join(' ')) }); assert.equal(await c.load(), 0);
  assert.ok((await c.add({ url: 'https://depois.com/' })).ok);
  const copia = fs.readdirSync(dataDir).find(f => f.includes('.corrupt-'));
  assert.ok(copia && fs.readFileSync(path.join(dataDir, copia), 'utf8').includes('https://meio')); assert.ok(!log.join().includes('meio'));
});

test('janela do jogo: pasta de dados do portátil, endereços e janelas novas', () => {
  const h = require('../../main/fork/web-game-host'), win = process.platform !== 'linux';
  if (win) {
    assert.equal(h.rootOf({ packaged: true, env: { PORTABLE_EXECUTABLE_DIR: 'D:\\Jogos' }, execPath: 'C:\\Temp\\x\\O.exe' }), 'D:\\Jogos');
    assert.equal(h.rootOf({ packaged: true, env: {}, execPath: path.join('C:', 'O', 'O.exe') }), path.join('C:', 'O'));
    assert.equal(h.rootOf({ packaged: false, env: {} }), path.resolve(__dirname, '..', '..'));
  }
  for (const u of ['https://a.com/', 'about:blank']) assert.ok(h.allowedUrl(u, false), u);
  for (const u of ['http://127.0.0.1:80/', 'http://a.com', 'file:///C:/x', 'steam://run/1', 'ms-settings:', 'data:text/html,x', 'x']) assert.ok(!h.allowedUrl(u, false), u);
  assert.ok(h.allowedUrl('http://127.0.0.1:80/', true)); assert.ok(!h.allowedUrl('http://127.0.0.1:80@mal.example/', true));
  assert.equal(h.titleOf('about:blank', 'accounts.google.com · Entrar', 'jogo.com'), 'jogo.com · accounts.google.com · Entrar');
  assert.deepEqual([h.POPUP.frame, h.POPUP.alwaysOnTop, h.POPUP.show, h.POPUP.closable, h.POPUP.opacity], [true, false, true, true, 1]);
  assert.equal(h.titleOf('https://login.site.com/x', 'Entrar'), 'login.site.com · Entrar'); assert.equal(h.titleOf('about:blank', 'Entrar'), 'página sem endereço · Entrar');
});

test('lista em outro formato vira cópia; se a cópia falhar, nada é gravado por cima', async t => {
  const dataDir = pasta(t), arq = path.join(dataDir, FILE), estranha = '{"games":{"a":"https://guardar.com/"}}';
  fs.writeFileSync(arq, estranha);
  const w = createWebGames({ dataDir, exe: 'x' }), renomear = fs.promises.rename;
  fs.promises.rename = (de, para) => (/corrupt/.test(para) ? Promise.reject(Object.assign(new Error('presa'), { code: 'EBUSY' })) : renomear(de, para));
  try {
    await assert.rejects(w.load()); await assert.rejects(w.add({ url: 'https://novo.com/' }));
    assert.equal(fs.readFileSync(arq, 'utf8'), estranha, 'o arquivo continua como estava'); assert.equal(w.count(), 0);
  } finally { fs.promises.rename = renomear; }
  assert.ok((await w.add({ url: 'https://novo.com/' })).ok, 'com a cópia possível, volta a gravar');
  const copia = fs.readdirSync(dataDir).find(f => f.includes('.corrupt-')); assert.equal(fs.readFileSync(path.join(dataDir, copia), 'utf8'), estranha);
});
