'use strict';
// [FORK] RetroAchievements por perfil, na nuvem, e a lista completa sem jogar (docs/RETROACHIEVEMENTS-PLAN.md).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createRaContas, contasDoPlaynite } = require('../../main/fork/ra-contas');
const { createRaListas } = require('../../main/fork/ra-listas');
const { createAchievementsManager } = require('../../main/fork/achievements');

const pasta = () => fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-ra-'));
const cofre = { isEncryptionAvailable: () => true, encryptString: s => Buffer.from([...Buffer.from(s)].map(b => b ^ 90)), decryptString: b => Buffer.from([...b].map(x => x ^ 90)).toString() };
function servidor() {
  const contas = []; let em = 0;
  const s = { contas, gravacoes: 0, trocar: async o => {
    if (o.esquecer) { const i = contas.findIndex(c => c.perfil === o.esquecer); if (i >= 0) contas.splice(i, 1); }
    if (!o.gravar) return { contas: contas.map(c => ({ ...c })) };
    s.gravacoes++; const perfil = o.gravar.perfil.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), i = contas.findIndex(c => c.perfil === perfil);
    if (i >= 0) contas.splice(i, 1);
    contas.push({ ...o.gravar, perfil, em: ++em }); return { em, contas: [] };
  } };
  return s;
}
function aparelho({ nuvem = null, ra = { user: '', key: '' }, perfis = { p1: 'Ana', p2: 'Bia' }, dir = pasta(), logs = [], cifra = true } = {}) {
  const a = { dir, logs, ativo: 'p1', perfis, cfg: { ra: { enabled: true, ...ra } }, testes: 0, espera: null };
  a.m = createRaContas({ dataDir: dir, safeStorage: { ...cofre, isEncryptionAvailable: () => cifra }, log: (...x) => logs.push(x.join(' ')), esperaMs: 1e6,
    perfil: () => ({ id: a.ativo, nome: a.perfis[a.ativo], unico: Object.keys(a.perfis).length === 1 }), getRa: () => a.cfg.ra,
    aplicar: c => a.salvaCfg({ ...a.cfg.ra, ...c }), nuvem: nuvem && { temChave: () => true, trocar: nuvem.trocar },
    testar: async (user, key) => { a.testes++; await a.espera; if (/ruim/.test(key)) throw new Error('chave recusada: ' + key); return { user, points: 10 }; } });
  a.salvaCfg = r => { a.cfg = { ra: a.m.daConfig(r) }; }; // o applyCfg do main
  a.troca = id => { a.ativo = id; return a.m.trocarPerfil(); };
  return a;
}

test('cada perfil tem a sua conta, e a que já existia fica com quem estava usando', async () => {
  const a = aparelho({ ra: { user: 'ana', key: 'k-ana' } });
  await a.m.iniciar();
  await a.troca('p2');
  assert.deepEqual([a.cfg.ra.user, a.cfg.ra.key], ['', '']);
  await a.m.salvar({ user: 'bia', key: 'k-bia' });
  await a.troca('p1');
  assert.deepEqual([a.cfg.ra.user, a.cfg.ra.key, a.cfg.ra.enabled], ['ana', 'k-ana', true]);
  await a.troca('p2');
  assert.equal(a.cfg.ra.user, 'bia');
  const b = aparelho({ dir: a.dir, ra: { user: 'ana', key: 'k-ana' } }); // reabriu com o outro perfil ativo
  b.ativo = 'p2'; await a.m.gravado(); await b.m.iniciar();
  assert.equal(b.cfg.ra.user, 'bia');
});

test('sem a cifra do Windows a conta antiga continua valendo, nem favorito nem troca de perfil a apagam', async () => {
  const a = aparelho({ ra: { user: 'ana', key: 'k-ana' }, cifra: false }); await a.m.iniciar();
  await a.m.trocarPerfil(); assert.equal(a.cfg.ra.user, 'ana');
  await a.troca('p2'); assert.equal(a.cfg.ra.user, 'ana');
});

test('a chave não fica legível no disco nem no log', async () => {
  const a = aparelho(); await a.m.iniciar();
  await a.m.salvar({ user: 'ana', key: 'chave-secreta' });
  assert.ok(!fs.readFileSync(path.join(a.dir, 'ra-contas.json'), 'utf8').includes('chave-secreta'));
  assert.ok(!a.logs.join('\n').includes('chave-secreta'));
});

test('a tela que ainda tem a conta do outro perfil não a grava no perfil novo; a troca feita de propósito vale', async () => {
  const a = aparelho({ ra: { user: 'ana', key: 'k-ana' } }); await a.m.iniciar();
  await a.troca('p2');
  a.salvaCfg({ user: 'ana', key: 'k-ana', enabled: false }); // configuração antiga salva por outro motivo
  assert.deepEqual([a.cfg.ra.user, a.cfg.ra.enabled], ['', false]);
  a.salvaCfg({ user: 'caio', key: '' }); // digitando: só o usuário
  assert.equal((await a.m.estado()).user, '');
  a.salvaCfg({ user: 'caio', key: 'k-caio' });
  assert.equal((await a.m.estado()).user, 'caio');
  await a.troca('p1');
  assert.equal(a.cfg.ra.user, 'ana');
});

test('a conta vai para a nuvem e vale no outro aparelho, pelo nome do perfil', async () => {
  const n = servidor(), pc = aparelho({ nuvem: n }), ally = aparelho({ nuvem: n, perfis: { p1: 'Bia', p2: 'ána' } });
  await pc.m.iniciar(); await ally.m.iniciar();
  await pc.m.salvar({ user: 'ana', key: 'k-ana' }); await pc.m.sincronizar();
  assert.equal((await pc.m.estado()).enviada, true);
  await ally.m.sincronizar();
  assert.equal(ally.cfg.ra.user, '', 'a Bia não recebe a conta da Ana');
  await ally.troca('p2'); await ally.m.sincronizar();
  assert.deepEqual([ally.cfg.ra.user, ally.cfg.ra.key], ['ana', 'k-ana']);
  await pc.m.sincronizar(); await ally.m.sincronizar();
  assert.equal(n.gravacoes, 1, 'sem mudança, ninguém regrava');
  await ally.m.salvar({ user: 'ana2', key: 'k-2' }); await ally.m.sincronizar(); await pc.m.sincronizar();
  assert.equal(pc.cfg.ra.user, 'ana2');
  await ally.m.salvar({ user: '', key: '' }); await ally.m.sincronizar(); await pc.m.sincronizar();
  assert.equal(pc.cfg.ra.user, '', 'tirar a conta vale em todos');
});

test('nuvem: conta errada não sobe, perfil único adota a única conta, e a antiga deste PC não passa por cima da da nuvem', async () => {
  const n = servidor(), a = aparelho({ nuvem: n }); await a.m.iniciar();
  a.salvaCfg({ user: 'ana', key: 'ruim' });
  await assert.rejects(a.m.sincronizar()); assert.equal(n.gravacoes, 0);
  await n.trocar({ gravar: { perfil: 'principal', usuario: 'dono', chave: 'k' } });
  const b = aparelho({ nuvem: n, perfis: { p1: 'Jogador' } }); await b.m.iniciar(); await b.m.sincronizar();
  assert.equal(b.cfg.ra.user, 'dono');
  await b.m.sincronizar(); assert.equal(n.contas.length, 1, 'adotar não cria outra cópia');
  await n.trocar({ gravar: { perfil: 'principal', usuario: 'dono2', chave: 'k2' } }); await b.m.sincronizar(); assert.equal(b.cfg.ra.user, 'dono2');
  const c = aparelho({ nuvem: n, perfis: { p1: 'Principal', p2: 'x' }, ra: { user: 'velha', key: 'v' } }); await c.m.iniciar(); await c.m.sincronizar();
  assert.equal(c.cfg.ra.user, 'dono2');
});

test('trocar de perfil enquanto o site responde: a conta fica com quem pediu', async () => {
  const n = servidor(), a = aparelho({ nuvem: n }); await a.m.iniciar();
  let solta; a.espera = new Promise(r => { solta = r; });
  const salvando = a.m.salvar({ user: 'ana', key: 'k-ana' });
  await a.troca('p2'); solta(); await salvando;
  assert.equal(a.cfg.ra.user, '');
  a.salvaCfg({ ...a.cfg.ra }); await a.m.sincronizar();
  assert.equal(n.contas.length, 0, 'a Bia não manda a conta da Ana');
  await a.troca('p1'); assert.equal(a.cfg.ra.user, 'ana');
  await a.m.sincronizar(); assert.deepEqual(n.contas.map(c => [c.perfil, c.usuario]), [['ana', 'ana']]);
});

test('Ajustes aberto desde antes não devolve a conta velha nem a manda para a nuvem', async () => {
  const n = servidor(), a = aparelho({ nuvem: n }); await a.m.iniciar();
  await a.m.salvar({ user: 'velha', key: 'v' }); await a.m.sincronizar();
  const tela = { ...a.cfg.ra };
  await n.trocar({ gravar: { perfil: 'ana', usuario: 'nova', chave: 'n' } }); await a.m.sincronizar();
  a.salvaCfg({ ...tela, enabled: false });
  assert.deepEqual([a.cfg.ra.user, a.cfg.ra.enabled], ['nova', false]);
  await a.m.sincronizar(); assert.equal(n.contas[0].usuario, 'nova');
  await a.m.salvar({ user: 'velha', key: 'v' }); assert.equal(a.cfg.ra.user, 'velha', 'voltar de propósito vale');
});

test('pasta copiada de outro PC: a chave que não abre dá lugar à da nuvem', async () => {
  const n = servidor(), a = aparelho({ nuvem: n }); await a.m.iniciar();
  await a.m.salvar({ user: 'ana', key: 'k-ana' }); await a.m.sincronizar(); await a.m.gravado();
  const f = path.join(a.dir, 'ra-contas.json'), j = JSON.parse(fs.readFileSync(f, 'utf8')); j.contas.p1.enc = 7; fs.writeFileSync(f, JSON.stringify(j));
  const b = aparelho({ nuvem: n, dir: a.dir, ra: { user: 'ana', key: '' } }); await b.m.iniciar();
  assert.equal(b.cfg.ra.user, ''); await b.m.sincronizar();
  assert.deepEqual([b.cfg.ra.user, b.cfg.ra.key], ['ana', 'k-ana']);
});

test('servidor ainda sem a rota: a conta continua valendo aqui', async () => {
  const a = aparelho({ nuvem: { trocar: async () => { throw new Error('404'); } } }); await a.m.iniciar();
  await a.m.salvar({ user: 'ana', key: 'k' });
  await assert.rejects(a.m.sincronizar());
  assert.equal(a.cfg.ra.user, 'ana'); assert.equal((await a.m.estado()).enviada, false);
});

test('Playnite: acha a conta nos dois plugins, pula a recusada e nunca mostra a chave', async () => {
  const raiz = pasta(), w = (n, j) => { fs.mkdirSync(path.join(raiz, 'ExtensionsData', n), { recursive: true }); fs.writeFileSync(path.join(raiz, 'ExtensionsData', n, 'config.json'), j); };
  w('a', JSON.stringify({ RetroAchievementsUser: 'ana', RetroAchievementsKey: 'ruim-1' }));
  w('b', '\uFEFF' + JSON.stringify({ Persisted: { ProviderSettings: { RetroAchievements: { RaUsername: 'ana', RaWebApiKey: ' boa ' } } } }));
  w('c', '{ "RetroAchievementsKey": quebrado'); w('d', '{"outro":1}');
  assert.equal((await contasDoPlaynite([raiz])).length, 2);
  const a = aparelho(); await a.m.iniciar();
  assert.deepEqual(await a.m.importar([raiz]), { ok: true, user: 'ana', points: 10 });
  assert.equal(a.cfg.ra.key, 'boa');
  fs.rmSync(path.join(raiz, 'ExtensionsData', 'b'), { recursive: true });
  const r = await a.m.importar([raiz]);
  assert.equal(r.code, 'recusada'); assert.ok(!r.error.includes('ruim-1'));
  assert.equal((await a.m.importar([])).code, 'sem-playnite'); assert.equal((await a.m.importar([pasta()])).code, 'sem-conta');
});

function conquistas(dir = pasta()) {
  const x = { dir, conta: 'ana', ganhas: 0, pedidos: [] };
  x.prateleiras = [{ id: 'gba', games: [{ id: 'gba:metroid', kind: 'rom', title: 'Metroid Fusion' }, { id: 'gba:hack', kind: 'rom', title: 'Sem Conquista' }] }, { id: 'sw', games: [{ id: 'sw:x', kind: 'rom', title: 'Switch' }] }];
  x.m = createAchievementsManager({ dataDir: dir, getShelves: () => x.prateleiras, getRaConta: () => x.conta,
    getEmulatorProgress: async ({ title }) => { x.pedidos.push(title); if (x.aoPedir) x.aoPedir(); return { total: 3, achievements: [1, 2, 3].map(i => ({ id: i, title: 'C' + i, desc: 'd', points: 5, earned: i <= x.ganhas, date: null, badge: '' })) }; } });
  x.listas = createRaListas({ prateleiras: () => x.prateleiras, temConsole: id => id === 'gba', conta: () => x.conta, passoMs: 0, falta: x.m.faltaRa, gravar: x.m.gravarPendente,
    buscar: id => x.m.refreshGame(id, { batch: 60000 }), progresso: async () => ({ 'Metroid Fusion': { total: 3, earned: x.ganhas } }) });
  return x;
}

test('jogo retrô nunca jogado ganha a lista completa, uma vez só, e volta ao reabrir', async () => {
  const x = conquistas();
  assert.deepEqual(await x.listas.rodar(), { baixadas: 1 });
  const g = await x.m.game('gba:metroid');
  assert.deepEqual([g.total, g.earned, g.achievements.length], [3, 0, 3]);
  await x.listas.rodar(); assert.deepEqual(x.pedidos, ['Metroid Fusion']);
  x.ganhas = 2; await x.listas.rodar(); // jogou em outro aparelho
  assert.equal((await x.m.game('gba:metroid')).earned, 2);
  const y = conquistas(x.dir); assert.equal((await y.m.game('gba:metroid')).total, 3);
  assert.equal(JSON.parse(fs.readFileSync(path.join(x.dir, 'achievements.json'), 'utf8')).games.length, 0);
});

test('a varredura marcada para logo não é adiada pela Biblioteca que se remonta', async () => {
  const x = conquistas();
  x.listas.agendar(20); x.listas.agendar(60000);
  const vivo = setTimeout(() => {}, 1000);
  for (let i = 0; i < 40 && !x.pedidos.length; i++) await new Promise(r => setTimeout(r, 20));
  clearTimeout(vivo); x.listas.parar();
  assert.equal(x.pedidos.length, 1);
});

test('as conquistas de um perfil não aparecem no outro', async () => {
  const x = conquistas(); x.ganhas = 3; await x.listas.rodar();
  x.conta = 'bia'; x.ganhas = 0;
  assert.equal(await x.m.game('gba:metroid'), null);
  await x.listas.rodar();
  assert.equal((await x.m.game('gba:metroid')).earned, 0);
  assert.equal((await x.m.list({})).summary.earned, 0);
  x.conta = 'Ana'; assert.equal((await x.m.game('gba:metroid')).earned, 3);
  x.conta = ''; assert.equal((await x.m.list({})).summary.games, 0);
});

test('o registro de antes da conta por perfil passa para a conta, sem repetir o jogo', async () => {
  const dir = pasta();
  fs.writeFileSync(path.join(dir, 'achievements.json'), JSON.stringify({ games: [{ key: 'RetroAchievements:gba:metroid', provider: 'RetroAchievements', providerGameId: 'gba:metroid', libraryId: 'gba:metroid', title: 'Metroid Fusion', achievements: [{ id: '3', name: 'C3', unlocked: true }] }] }));
  const x = conquistas(dir); await x.listas.rodar();
  const l = await x.m.list({});
  assert.deepEqual([l.count, l.summary.earned, l.summary.total], [1, 0, 3], 'o que o site diz desta conta vale');
});

test('trocar de perfil no meio da consulta não mistura as conquistas', async () => {
  const x = conquistas(); x.ganhas = 3;
  x.aoPedir = () => { x.conta = 'bia'; };
  await x.m.refreshGame('gba:metroid');
  assert.equal(await x.m.game('gba:metroid'), null);
  x.conta = 'ana'; assert.equal(await x.m.game('gba:metroid'), null);
});

test('o mesmo jogo na Steam não é trocado pelo do RetroAchievements', async () => {
  const dir = pasta();
  fs.writeFileSync(path.join(dir, 'achievements.json'), JSON.stringify({ games: [{ key: 'Steam:9', provider: 'Steam', providerGameId: '9', title: 'Metroid Fusion', achievements: [{ id: 'z', name: 'Z', unlocked: true }] },
    { key: 'RetroAchievements:7', provider: 'RetroAchievements', providerGameId: '7', title: 'Antigo', achievements: [{ id: 'q', name: 'Q' }] }] }));
  const x = conquistas(dir); await x.listas.rodar();
  assert.equal((await x.m.game('gba:metroid')).total, 3);
  assert.equal((await x.m.game('Steam:9')).earned, 1);
  assert.equal((await conquistas(dir).m.list({})).count, 3, 'o registro antigo passou para o arquivo novo');
});
