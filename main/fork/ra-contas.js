'use strict';
// [FORK] A conta do RetroAchievements de cada perfil do Orbitals (docs/RETROACHIEVEMENTS-PLAN.md, D1 a D3).
//   ra-contas.json: { contas: { p1: { user, enc, em, sujo, nome } } }; a chave cifrada pelo Windows (safeStorage).
// O motor (main/ra.js) continua lendo cfg.ra: aqui se troca o que está lá quando o perfil muda. Na nuvem a conta é guardada
// pelo nome do perfil, porque o id (p1, p2) é de cada aparelho. A chave nunca vai para log nem para mensagem de erro.
const path = require('path');
const fs = require('fs').promises;
const fsx = require('./util/fsx');
const { t } = require('./i18n');

const nomeDe = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase().slice(0, 60);
const limpa = r => ({ user: String((r && r.user) || '').trim().slice(0, 100), key: String((r && r.key) || '').trim().slice(0, 200) });
const VAZIA = Object.freeze({ user: '', key: '' });
const igual = (a, b) => a.user === b.user && a.key === b.key;

/** Contas do RetroAchievements nos plugins do Playnite (SuccessStory e PlayniteAchievements), sem repetir. Só lê. */
async function contasDoPlaynite(raizes, log = () => {}) {
  const out = [];
  for (const raiz of raizes) {
    const dir = path.join(raiz, 'ExtensionsData');
    const nomes = await fs.readdir(dir).catch(() => []);
    for (const nome of nomes.slice(0, 500)) {
      const file = path.join(dir, nome, 'config.json');
      try {
        const st = await fs.stat(file).catch(() => null);
        if (!st || !st.isFile() || st.size > 8 * 1024 * 1024) continue;
        const bruto = (await fs.readFile(file, 'utf8')).replace(/^\uFEFF/, '');
        if (!/RetroAchievements|RaWebApiKey/.test(bruto)) continue;
        const j = JSON.parse(bruto);
        const p = j.Persisted && j.Persisted.ProviderSettings && j.Persisted.ProviderSettings.RetroAchievements;
        for (const c of [{ user: j.RetroAchievementsUser, key: j.RetroAchievementsKey }, p && { user: p.RaUsername, key: p.RaWebApiKey }]) {
          const conta = limpa(c);
          if (conta.user && conta.key && !out.some(x => igual(x, conta))) out.push(conta);
        }
      } catch (e) { log('[fork:ra] configuração do Playnite ilegível:', e.code || e.name); } // e.message do JSON pode citar o conteúdo
    }
  }
  return out;
}

/** Pastas do Playnite: as que o app já conhece e as portáteis na raiz de cada disco. */
async function pastasDoPlaynite(conhecida = '', discos = 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
  const env = process.env;
  const todas = [conhecida, env.APPDATA && path.join(env.APPDATA, 'Playnite'), env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Playnite'),
    ...[...discos].flatMap(d => [`${d}:\\Playnite`, `${d}:\\Jogos\\Playnite`, `${d}:\\Games\\Playnite`])].filter(Boolean);
  const vistas = new Set(), out = [];
  await Promise.all(todas.map(async (dir, i) => { if (await fsx.exists(path.join(dir, 'ExtensionsData'))) out.push([i, dir]); }));
  for (const [, dir] of out.sort((a, b) => a[0] - b[0])) vistas.add(path.resolve(dir));
  return [...vistas];
}

function createRaContas({ dataDir, safeStorage, perfil = () => ({ id: 'p1', nome: '', unico: true }), getRa = () => ({}), aplicar = () => {}, testar,
  nuvem = null, log = () => {}, onChanged = () => {}, esperaMs = 3000 }) {
  const file = path.join(dataDir, 'ra-contas.json');
  let contas = null, lendo = null, gravando = Promise.resolve(), aplicando = false, emUso = '', timer = null, indo = null, proxima = null, parado = false;
  const abertas = {};
  const passadas = new Set(); // contas que já estiveram em cfg.ra nesta sessão e saíram: uma tela aberta desde antes ainda pode salvá-las
  const marca = c => JSON.stringify([c.user, c.key]);

  const cifra = () => { try { return !!(safeStorage && safeStorage.isEncryptionAvailable()); } catch (e) { log('[fork:ra] cifra do Windows indisponível:', e.message); return false; } };
  function load() {
    if (!lendo) lendo = fsx.readJson(file, {}).then(j => { contas = (j && j.contas && typeof j.contas === 'object') ? j.contas : {}; });
    return lendo;
  }
  function gravar() {
    const copia = JSON.parse(JSON.stringify({ contas }));
    const p = gravando.then(() => fsx.writeJsonAtomic(file, copia));
    gravando = p.catch(e => log('[fork:ra] não gravou a conta:', e.message));
    return p;
  }
  /** A conta do perfil; null = nunca teve uma, { user: '' } = a pessoa tirou, undefined = existe e não abre neste PC. */
  function conta(id) {
    const c = contas[id];
    if (!c) return null;
    if (!c.user) return { user: '', key: '' };
    if (abertas[id]) return abertas[id];
    try { return (abertas[id] = { user: c.user, key: safeStorage.decryptString(Buffer.from(c.enc, 'base64')) }); }
    catch (e) { log('[fork:ra] a chave guardada não abriu aqui (pasta copiada de outro PC?):', e.name); return undefined; }
  }
  /** sujo: falta mandar para a nuvem. 'migrada' = veio da configuração antiga, então a da nuvem, se houver, vence. */
  function por(id, c, extra) {
    if (c.user && !cifra()) return false;
    if (c.user) abertas[id] = c; else delete abertas[id];
    contas[id] = { user: c.user, enc: c.user ? safeStorage.encryptString(c.key).toString('base64') : '', em: (contas[id] && contas[id].em) || 0, nome: (contas[id] && contas[id].nome) || '', ...extra };
    return true;
  }
  function usar(c) {
    const antes = limpa(getRa());
    if (igual(antes, c)) return;
    passadas.add(marca(antes)); passadas.delete(marca(c));
    aplicando = true;
    try { aplicar(c); } finally { aplicando = false; }
    onChanged();
  }

  /** Toda configuração salva passa por aqui (síncrono). Conta que nunca se viu é a pessoa trocando; uma que já saiu é cópia velha
   *  da configuração, e não passa por cima da de agora. Quem quer voltar a uma antiga ou tirar a conta usa salvar(). */
  function daConfig(ra) {
    if (!contas || aplicando || !ra) return ra;
    const { id } = perfil(), nova = limpa(ra), tenho = conta(id);
    if (tenho && igual(tenho, nova)) return ra;
    if (passadas.has(marca(nova))) return { ...ra, ...(tenho || VAZIA) };
    if (nova.user && !nova.key) return ra; // digitou só o usuário: a conta ainda não está completa
    if (!nova.user && (!tenho || !tenho.user)) return ra;
    if (por(id, nova.user ? nova : VAZIA, { sujo: true })) { gravar().catch(() => {}); marcar(); }
    passadas.add(marca(limpa(getRa())));
    return ra;
  }

  async function trocarPerfil() {
    await load();
    if (!emUso || perfil().id === emUso) return; // o aviso de perfis vem também a cada favorito
    emUso = perfil().id;
    if (Object.keys(contas).length) usar(conta(emUso) || VAZIA); // sem nenhuma conta guardada não há o que trocar
    marcar(0);
  }

  async function iniciar() {
    await load();
    emUso = perfil().id;
    const { id } = perfil(), c = conta(id), antiga = limpa(getRa());
    if (c || c === undefined) usar(c || VAZIA);
    else if (antiga.user && antiga.key && !Object.keys(contas).length) { if (por(id, antiga, { sujo: 'migrada' })) await gravar(); }
    else if (Object.keys(contas).length) usar(VAZIA);
  }

  /** A conta é de quem estava no perfil quando pediu, mesmo que o perfil troque enquanto o site responde. Sem usuário, tira a conta. */
  async function salvar(dados, id = perfil().id) {
    await load();
    const nova = limpa(dados);
    if (!nova.user && !nova.key) {
      por(id, VAZIA, { sujo: true }); await gravar();
      if (perfil().id === id) usar(VAZIA);
      marcar(0);
      return { ok: true, user: '', points: 0 };
    }
    if (!nova.user || !nova.key) throw new Error(t('Preencha usuário e chave primeiro'));
    const r = await testar(nova.user, nova.key);
    if (!por(id, nova, { sujo: true })) log('[fork:ra] sem cifra do Windows: a conta fica só na configuração');
    else await gravar();
    if (perfil().id === id) usar(nova);
    marcar(0);
    return { ok: true, user: String((r && r.user) || nova.user), points: Number(r && r.points) || 0 };
  }

  /** Lê do Playnite e fica com a primeira conta que o site aceita. */
  async function importar(raizes) {
    const { id } = perfil(), achadas = await contasDoPlaynite(raizes, log);
    if (!achadas.length) return { ok: false, code: raizes.length ? 'sem-conta' : 'sem-playnite' };
    let erro = '';
    for (const c of achadas) {
      try { return await salvar(c, id); } catch (e) { erro = String((e && e.message) || e).split(c.key).join('•••'); }
    }
    return { ok: false, code: 'recusada', error: erro };
  }

  // ---------- nuvem ----------
  const temNuvem = () => !!(nuvem && nuvem.temChave());
  function marcar(ms = esperaMs) {
    if (parado || !temNuvem()) return;
    clearTimeout(timer);
    timer = setTimeout(() => sincronizar().catch(e => log('[fork:ra] nuvem:', e.message)), ms);
    if (timer.unref) timer.unref();
  }
  /** Manda a conta do perfil se mudou aqui; senão adota a da nuvem, se for mais nova. */
  function sincronizar() {
    // uma por vez, e quem chega no meio espera a seguinte: a que já saiu pode não ter visto a mudança
    if (indo) return proxima || (proxima = indo.catch(() => {}).then(() => { proxima = null; return sincronizar(); }));
    indo = (async () => {
      await load();
      if (!temNuvem()) return { ok: false, code: 'sem-nuvem' };
      const p = perfil(), nome = nomeDe(p.nome), local = contas[p.id], c = conta(p.id);
      const lista = ((await nuvem.trocar({})) || {}).contas;
      if (!Array.isArray(lista)) return { ok: false, code: 'servidor-antigo' };
      let la = lista.find(x => x && nomeDe(x.perfil) === nome) || (local && local.de && lista.find(x => x && x.perfil === local.de));
      if (!la && !local && p.unico && lista.filter(x => x && x.usuario).length === 1) la = lista.find(x => x && x.usuario); // um perfil só aqui, uma conta só lá
      const mudouNome = local && !local.de && local.nome && local.nome !== nome && c && c.user;
      if (c && local && (local.sujo === true || mudouNome || (local.sujo === 'migrada' && !la))) {
        try { if (c.user && local.sujo) await testar(c.user, c.key); } // conta errada não vai para os outros aparelhos
        catch (e) { if (la && la.usuario && Number(la.em) > (local.em || 0)) return await receber(la); throw e; }
        const r = await nuvem.trocar({ gravar: { perfil: p.nome, usuario: c.user, chave: c.key }, ...(mudouNome ? { esquecer: local.nome } : {}) });
        if (contas[p.id] === local) { contas[p.id] = { ...local, em: Number(r && r.em) || 0, sujo: false, nome, de: '' }; await gravar(); }
        return { ok: true, enviada: true };
      }
      if (la && (!local || c === undefined || Number(la.em) > (local.em || 0) || local.sujo === 'migrada')) {
        if (!la.usuario && !local) return { ok: true };
        return await receber(la);
      }
      return { ok: true };

      async function receber(x) {
        if (contas[p.id] !== local) return { ok: true }; // a pessoa mexeu na conta no meio: a próxima resolve
        const nova = limpa({ user: x.usuario, key: x.chave });
        if (!por(p.id, nova.key ? nova : VAZIA, { em: Number(x.em) || 0, sujo: false, nome, de: x.perfil === nome ? '' : String(x.perfil) })) return { ok: true };
        await gravar();
        if (perfil().id === p.id) usar(conta(p.id) || VAZIA);
        return { ok: true, recebida: true };
      }
    })().finally(() => { indo = null; });
    return indo;
  }

  async function estado() {
    await load();
    const c = contas[perfil().id];
    return { user: (c && c.user) || '', nuvem: temNuvem(), enviada: !!(c && c.user && !c.sujo && c.em) };
  }
  return { iniciar, daConfig, trocarPerfil, salvar, importar, sincronizar, estado, parar: () => { parado = true; clearTimeout(timer); }, gravado: () => gravando };
}

module.exports = { createRaContas, contasDoPlaynite, pastasDoPlaynite };
