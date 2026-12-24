'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createFileManager, cleanPath, badName, numbered, kindOf } = require('../../main/fork/file-manager');

// uma "máquina" em pasta temporária: usuário, Windows, dados do Orbitals e uma Lixeira falsa
async function maquina(t, opts = {}) {
  const raiz = await fsp.realpath(await fsp.mkdtemp(path.join(os.tmpdir(), 'fork-files-')));
  const em = (...p) => path.join(raiz, ...p);
  for (const d of ['user/Downloads', 'user/Documents', 'windows', 'dados', 'app', 'lixo']) await fsp.mkdir(em(d), { recursive: true });
  const eventos = [], abertos = [];
  let espera = [];
  const fm = createFileManager({
    dataDir: em('dados'), ownDirs: [em('app')], protectedDirs: [em('windows')], env: {}, drives: [raiz],
    knownFolder: k => ({ home: em('user'), downloads: em('user/Downloads'), documents: em('user/Documents') })[k] || '',
    openPath: async p => { abertos.push(p); return ''; },
    trashItem: async p => { await fsp.rename(p, em('lixo', Date.now() + '-' + path.basename(p))); },
    onProgress: p => { eventos.push(p); if (p.state !== 'running') espera.splice(0).forEach(f => f(p)); },
    ...opts
  });
  t.after(async () => { await fm.dispose(); await fsp.rm(raiz, { recursive: true, force: true }); });
  const fim = () => new Promise(ok => { const u = eventos.at(-1); if (u && u.state !== 'running' && !fm.status().id) ok(u); else espera.push(ok); });
  const rodar = async o => { eventos.length = 0; const r = await fm.transfer(o); return r.id ? { ...r, fim: await fim() } : r; };
  return { em, fm, eventos, abertos, fim, rodar, escreve: (p, v) => { fs.mkdirSync(path.dirname(em(p)), { recursive: true }); fs.writeFileSync(em(p), v); }, le: p => fs.readFileSync(em(p), 'utf8'), tem: p => fs.existsSync(em(p)) };
}

test('nomes e caminhos vindos da tela', () => {
  for (const n of ['', ' ', 'a/b', 'a\\b', 'x:y', 'fim.', 'fim ', 'CON', 'nul.txt', 'COM1.log', 'a'.repeat(201), 'a\u0000']) assert.ok(badName(n), JSON.stringify(n));
  for (const n of ['nota.txt', 'Meus jogos', '.config', 'console']) assert.equal(badName(n), '');
  for (const p of ['', null, 7, {}, 'jogos', '..\\x', '\\\\servidor\\pasta', '\\\\?\\C:\\x', 'C:', 'C:rel', 'C:\\a.txt:fluxo', 'C:\\a\u0000b']) assert.throws(() => cleanPath(p, true), undefined, String(p));
  assert.equal(cleanPath('C:\\a\\..\\b', true), path.resolve('C:\\a\\..\\b'));
  assert.equal(numbered('foto.jpg', 2), 'foto (2).jpg');
  assert.equal(numbered('v1.2', 2, true), 'v1.2 (2)');
  assert.deepEqual(['a.PNG', 'a.exe', 'a.lnk', 'a.zip', 'sem'].map(n => kindOf(n)), ['image', 'program', 'program', 'archive', 'other']);
});

test('lista a pasta, esconde o que é do Windows e diz quando ela é só para ver', async t => {
  const m = await maquina(t);
  m.escreve('user/a.txt', 'oi'); m.escreve('user/desktop.ini', 'x'); m.escreve('user/.9-1.fkpart', 'x');
  const r = await m.fm.list({ dir: m.em('user') });
  assert.equal(r.ok, true); assert.equal(r.writable, true); assert.equal(r.parent, m.em());
  assert.deepEqual(r.entries.map(e => [e.name, e.kind, e.size]).sort(), [['Documents', 'folder', 0], ['Downloads', 'folder', 0], ['a.txt', 'doc', 2]]);
  assert.equal((await m.fm.list({ dir: m.em('windows') })).writable, false);
  const falta = await m.fm.list({ dir: m.em('nada') });
  assert.equal(falta.ok, false); assert.match(falta.error, /Não está mais lá/);
  const p = await m.fm.places();
  assert.deepEqual(p.quick.map(q => q.id), ['home', 'downloads', 'documents']);
  assert.ok(p.drives[0].total > 0);
});

test('programa e tipo desconhecido só abrem depois de confirmar', async t => {
  const m = await maquina(t);
  m.escreve('user/foto.png', 'x'); m.escreve('user/jogo.exe', 'x'); m.escreve('user/dado.xyz', 'x');
  assert.deepEqual(await m.fm.open({ path: m.em('user/foto.png') }), { ok: true });
  assert.deepEqual(await m.fm.open({ path: m.em('user/jogo.exe') }), { ok: false, needsConfirm: true, program: true });
  assert.deepEqual(await m.fm.open({ path: m.em('user/dado.xyz'), confirmed: 'sim' }), { ok: false, needsConfirm: true, program: false });
  assert.deepEqual(m.abertos, [m.em('user/foto.png')]);
  assert.equal((await m.fm.open({ path: m.em('user/jogo.exe'), confirmed: true })).needsConfirm, true, 'sim sem ter perguntado sobre este arquivo não vale');
  m.escreve('user/jogo.exe', 'trocado');
  assert.equal((await m.fm.open({ path: m.em('user/jogo.exe'), confirmed: true })).needsConfirm, true, 'o arquivo mudou depois da pergunta');
  assert.equal((await m.fm.open({ path: m.em('user/jogo.exe'), confirmed: true })).ok, true);
  assert.equal((await m.fm.open({ path: m.em('user/jogo.exe'), confirmed: true })).needsConfirm, true, 'cada sim vale uma vez');
  assert.equal((await m.fm.open({ path: m.em('user') })).ok, false);
  assert.deepEqual((await m.fm.places()).recents.map(r => r.name), ['jogo.exe', 'foto.png']);
});

test('nada muda dentro do Windows nem do Orbitals, nem nas pastas do usuário por inteiro', async t => {
  const m = await maquina(t);
  m.escreve('windows/sys.dll', 'x'); m.escreve('dados/config.json', '{}'); m.escreve('app/main.js', 'x'); m.escreve('user/a.txt', 'a');
  for (const p of ['windows/sys.dll', 'dados/config.json', 'app/main.js', 'windows', 'dados', 'user', 'user/Downloads']) {
    assert.equal((await m.fm.trash({ paths: [m.em(p)] })).ok, false, p);
    assert.equal((await m.fm.rename({ path: m.em(p), name: 'novo' })).ok, false, p);
    assert.equal((await m.fm.transfer({ op: 'move', paths: [m.em(p)], dir: m.em('lixo') })).ok, false, p);
    assert.ok(m.tem(p), p);
  }
  for (const d of ['windows', 'dados', 'app']) {
    assert.equal((await m.fm.transfer({ op: 'copy', paths: [m.em('user/a.txt')], dir: m.em(d) })).ok, false, d);
    assert.equal((await m.fm.mkdir({ dir: m.em(d), name: 'x' })).ok, false, d);
  }
  assert.equal((await m.fm.trash({ paths: [m.em('user/a.txt'), m.em('windows/sys.dll')] })).ok, false);
  assert.ok(m.tem('user/a.txt'), 'um item barrado no meio não deixa mexer nos outros');
});

test('renomear e criar pasta nunca pegam um nome em uso', async t => {
  const m = await maquina(t);
  m.escreve('user/a.txt', 'a'); m.escreve('user/b.txt', 'b');
  assert.equal((await m.fm.rename({ path: m.em('user/a.txt'), name: 'b.txt' })).ok, false);
  assert.equal(m.le('user/b.txt'), 'b');
  assert.equal((await m.fm.rename({ path: m.em('user/a.txt'), name: 'A.txt' })).ok, true, 'só a caixa das letras');
  assert.equal((await m.fm.rename({ path: m.em('user/A.txt'), name: '..\\c.txt' })).ok, false);
  assert.equal((await m.fm.mkdir({ dir: m.em('user'), name: 'Nova' })).ok, true);
  assert.equal((await m.fm.mkdir({ dir: m.em('user'), name: 'Nova' })).ok, false);
});

test('copiar: conflito pergunta, manter os dois numera, substituir manda o antigo para a Lixeira', async t => {
  const m = await maquina(t);
  m.escreve('user/Documents/n.txt', 'novo'); m.escreve('user/Downloads/n.txt', 'antigo');
  const o = { op: 'copy', paths: [m.em('user/Documents/n.txt')], dir: m.em('user/Downloads') };
  assert.deepEqual(await m.fm.transfer(o), { ok: false, conflicts: ['n.txt'] });
  assert.equal(m.le('user/Downloads/n.txt'), 'antigo');
  const dois = await m.rodar({ ...o, conflict: 'both' });
  assert.deepEqual(dois.fim.names, ['n (2).txt']); assert.equal(m.le('user/Downloads/n (2).txt'), 'novo'); assert.equal(m.le('user/Downloads/n.txt'), 'antigo');
  await m.rodar({ ...o, conflict: 'replace' });
  assert.equal(m.le('user/Downloads/n.txt'), 'novo'); assert.equal(m.le('user/Documents/n.txt'), 'novo');
  assert.equal(fs.readFileSync(m.em('lixo', fs.readdirSync(m.em('lixo'))[0]), 'utf8'), 'antigo');
  const mesma = await m.rodar({ op: 'copy', paths: [m.em('user/Documents/n.txt')], dir: m.em('user/Documents') });
  assert.deepEqual(mesma.fim.names, ['n (2).txt']);
  assert.deepEqual(fs.readdirSync(m.em('user/Downloads')).filter(n => n.endsWith('.fkpart')), []);
});

test('substituir com a Lixeira falhando não troca nada', async t => {
  const m = await maquina(t, { trashItem: async () => { throw new Error('sem lixeira'); } });
  m.escreve('user/Documents/n.txt', 'novo'); m.escreve('user/Downloads/n.txt', 'antigo');
  const r = await m.rodar({ op: 'move', paths: [m.em('user/Documents/n.txt')], dir: m.em('user/Downloads'), conflict: 'replace' });
  assert.equal(r.fim.state, 'error');
  assert.equal(m.le('user/Downloads/n.txt'), 'antigo'); assert.equal(m.le('user/Documents/n.txt'), 'novo');
  assert.deepEqual(fs.readdirSync(m.em('user/Downloads')), ['n.txt']);
  assert.equal((await m.fm.trash({ paths: [m.em('user/Downloads/n.txt')] })).ok, false); assert.ok(m.tem('user/Downloads/n.txt'));
});

test('mover pasta leva tudo; pasta não vai para dentro dela mesma', async t => {
  const m = await maquina(t);
  m.escreve('user/Documents/p/x/y.txt', 'y');
  assert.equal((await m.fm.transfer({ op: 'move', paths: [m.em('user/Documents/p')], dir: m.em('user/Documents/p/x') })).ok, false);
  assert.equal((await m.fm.transfer({ op: 'copy', paths: [m.em('user/Documents/p')], dir: m.em('user/Documents/p/x') })).ok, false);
  assert.deepEqual(await m.fm.transfer({ op: 'move', paths: [m.em('user/Documents/p')], dir: m.em('user/Documents') }), { ok: true, nothing: true });
  const r = await m.rodar({ op: 'move', paths: [m.em('user/Documents/p')], dir: m.em('user/Downloads') });
  assert.equal(r.fim.state, 'done'); assert.equal(m.le('user/Downloads/p/x/y.txt'), 'y'); assert.equal(m.tem('user/Documents/p'), false);
});

test('cancelar a cópia não deixa nada pela metade, e só uma operação roda por vez', async t => {
  const m = await maquina(t);
  m.escreve('user/Documents/g.bin', Buffer.alloc(80 << 20)); m.escreve('user/Documents/b.txt', 'b');
  const o = { op: 'copy', paths: [m.em('user/Documents/g.bin')], dir: m.em('user/Downloads') };
  const [a, b] = await Promise.all([m.fm.transfer(o), m.fm.transfer({ ...o, paths: [m.em('user/Documents/b.txt')] })]);
  assert.equal([a, b].filter(r => r.ok).length, 1);
  m.fm.cancel({ id: (a.ok ? a : b).id });
  const f = await m.fim();
  if (a.ok) { assert.equal(f.state, 'canceled'); assert.deepEqual(fs.readdirSync(m.em('user/Downloads')), []); }
  assert.equal(m.fm.status().state, 'idle');
});

test('mover no mesmo disco nunca deixa o item com nome provisório, mesmo se a Lixeira travar no meio', async t => {
  let solta;
  const m = await maquina(t, { trashItem: () => new Promise((_ok, no) => { solta = () => no(new Error('app fechado')); }) });
  m.escreve('user/Documents/Saves/s.dat', 'unico'); m.escreve('user/Downloads/Saves/v.dat', 'velho');
  const p = m.rodar({ op: 'move', paths: [m.em('user/Documents/Saves')], dir: m.em('user/Downloads'), conflict: 'replace' });
  while (!solta) await new Promise(r => setTimeout(r, 5));
  assert.equal(m.le('user/Documents/Saves/s.dat'), 'unico', 'enquanto o antigo não sai, a origem está inteira e no lugar');
  assert.deepEqual(fs.readdirSync(m.em('user/Downloads')), ['Saves']);
  solta(); assert.equal((await p).fim.state, 'error'); assert.equal(m.le('user/Downloads/Saves/v.dat'), 'velho');
});

test('substituir: se outro programa recria o arquivo no meio, ele não é sobrescrito', async t => {
  const m = await maquina(t, { trashItem: async p => { await fsp.rename(p, p + '.lixo'); fs.writeFileSync(p, 'recriado pelo jogo'); } });
  m.escreve('user/Documents/s.dat', 'meu'); m.escreve('user/Downloads/s.dat', 'antigo');
  const r = await m.rodar({ op: 'move', paths: [m.em('user/Documents/s.dat')], dir: m.em('user/Downloads'), conflict: 'replace' });
  assert.equal(r.fim.state, 'error'); assert.equal(m.le('user/Downloads/s.dat'), 'recriado pelo jogo'); assert.equal(m.le('user/Documents/s.dat'), 'meu');
});

test('letra diferente que o Windows separa (K e k) não conta como o mesmo nome', async t => {
  const m = await maquina(t);
  m.escreve('user/\u212a.txt', 'kelvin'); m.escreve('user/k.txt', 'comum');
  assert.equal((await m.fm.rename({ path: m.em('user/\u212a.txt'), name: 'k.txt' })).ok, false);
  assert.equal(m.le('user/k.txt'), 'comum');
});

test('AppData: a parte do Windows é só para ver, os saves dos jogos seguem livres', async t => {
  const m = await maquina(t);
  const raiz = m.em(), roam = m.em('user/AppData/Roaming');
  m.escreve('user/AppData/Roaming/Microsoft/x.txt', 'x'); m.escreve('user/AppData/Roaming/Jogo/save.dat', 's'); m.escreve('user/a.bat', 'a');
  const fm = createFileManager({ dataDir: m.em('dados'), env: { APPDATA: roam, SystemRoot: m.em('windows') }, drives: [raiz], openPath: async () => '', trashItem: async () => {} });
  assert.equal((await fm.transfer({ op: 'copy', paths: [m.em('user/a.bat')], dir: path.join(roam, 'Microsoft') })).ok, false);
  assert.equal((await fm.rename({ path: path.join(roam, 'Microsoft'), name: 'x' })).ok, false);
  assert.equal((await fm.rename({ path: path.join(roam, 'Jogo', 'save.dat'), name: 'save2.dat' })).ok, true);
});

test('pasta com nome começado por ".." dentro da própria pasta também é recusada', async t => {
  const m = await maquina(t);
  m.escreve('user/A/..x/n.txt', 'n');
  assert.equal((await m.fm.transfer({ op: 'copy', paths: [m.em('user/A')], dir: m.em('user/A/..x') })).ok, false);
});

test('cópia interrompida por um fechamento sai na abertura seguinte; arquivo do usuário com nome parecido fica', async t => {
  const m = await maquina(t);
  const parte = m.em('user/Downloads/.1-1735000000000.fkpart');
  m.escreve('user/Downloads/.1-1735000000000.fkpart/a.bin', 'x'); m.escreve('user/Downloads/meu.fkpart', 'meu');
  m.escreve('dados/files.json', JSON.stringify({ parts: [parte, m.em('user/Downloads/meu.fkpart'), m.em('user')] }));
  m.escreve('user/Documents/n.txt', 'n');
  await m.rodar({ op: 'copy', paths: [m.em('user/Documents/n.txt')], dir: m.em('user/Downloads') });
  assert.deepEqual(fs.readdirSync(m.em('user/Downloads')).sort(), ['meu.fkpart', 'n.txt']);
  assert.deepEqual(JSON.parse(m.le('dados/files.json')).parts, []);
});

test('a marca "veio da internet" segue na cópia e no que sai do zip', { skip: process.platform !== 'win32' }, async t => {
  const Z = ':Zone.Identifier', marca = '[ZoneTransfer]\r\nZoneId=3\r\n';
  const m = await maquina(t, { extractZip: async (_z, dir) => { await fsp.mkdir(dir); await fsp.writeFile(path.join(dir, 'setup.exe'), 'x'); return { root: dir, files: ['setup.exe'] }; } });
  m.escreve('user/Documents/p.zip', 'z'); fs.writeFileSync(m.em('user/Documents/p.zip') + Z, marca);
  await m.rodar({ op: 'copy', paths: [m.em('user/Documents/p.zip')], dir: m.em('user/Downloads') });
  assert.equal(fs.readFileSync(m.em('user/Downloads/p.zip') + Z, 'utf8'), marca);
  assert.equal((await m.fm.extract({ path: m.em('user/Downloads/p.zip') })).ok, true); await m.fim();
  assert.equal(fs.readFileSync(m.em('user/Downloads/p/setup.exe') + Z, 'utf8'), marca);
});

test('extrair zip: pasta com o nome do arquivo, numerada quando já existe; outro formato é recusado', async t => {
  const m = await maquina(t, { extractZip: async (zip, dir) => { await fsp.mkdir(path.join(dir, 'r'), { recursive: true }); await fsp.writeFile(path.join(dir, 'r', 'a.txt'), 'a'); return { root: path.join(dir, 'r'), files: ['a.txt'] }; } });
  m.escreve('user/mod.zip', 'z'); m.escreve('user/mod/ja.txt', 'x'); m.escreve('user/mod.rar', 'r');
  assert.equal((await m.fm.extract({ path: m.em('user/mod.rar') })).ok, false);
  assert.equal((await m.fm.extract({ path: m.em('user/mod.zip') })).ok, true);
  assert.deepEqual((await m.fim()).names, ['mod (2)']);
  assert.equal(m.le('user/mod (2)/a.txt'), 'a');
  assert.deepEqual(fs.readdirSync(m.em('user')).filter(n => n.endsWith('.fkpart')), []);
});

test('miniatura só de imagem, vídeo e documento; favoritos sobrevivem', async t => {
  const pedidas = [];
  const m = await maquina(t, { makeThumb: async (_p, px) => { pedidas.push(px); return 'data:image/jpeg;base64,ag=='; } });
  m.escreve('user/f.png', 'x'); m.escreve('user/p.exe', 'x');
  assert.equal((await m.fm.thumb({ path: m.em('user/f.png'), size: 99999 })).url, 'data:image/jpeg;base64,ag==');
  assert.equal((await m.fm.thumb({ path: m.em('user/p.exe') })).ok, false);
  assert.deepEqual(pedidas, [1024]);
  await m.fm.favorite({ path: m.em('user/f.png'), on: true });
  assert.deepEqual((await m.fm.places()).favorites.map(f => f.name), ['f.png']);
  assert.deepEqual(JSON.parse(m.le('dados/files.json')).favorites, [m.em('user/f.png')]);
  assert.deepEqual((await m.fm.favorite({ path: m.em('user/f.png'), on: false })).favorites, []);
});
