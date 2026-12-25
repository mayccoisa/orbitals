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
