'use strict';
// [FORK] Contas das lojas de PC (IMPORTAR-LOJAS-PLAN, fatias 3 a 5): entrar, listar o que a pessoa tem, instalar pelo
// launcher oficial e desconectar. Uma conta por loja em cada perfil do Orbitals (D11).
//   lojas-contas.json: a sessão de cada loja, cifrada pelo Windows (safeStorage). Sem cifra disponível, não grava.
//   lojas-cache.json: a última lista e as fichas do catálogo; continua valendo sem rede ou com a sessão vencida (D12).
// A tela só recebe nome da conta, situação e jogos: token e código de login nunca saem daqui.
const path = require('path');
const fsx = require('./util/fsx');

const LOJAS = { epic: () => require('./lojas/epic'), gog: () => require('./lojas/gog') };
const IDS = Object.keys(LOJAS);

function createLojasContas({ dataDir, safeStorage, log = () => {}, now = Date.now, fetchFn = (u, o) => fetch(u, o), profileId = () => 'p1', enabled = () => true,
  abrirLogin, openExternal = async () => {}, temProtocolo = () => true, onChanged = () => {}, lojas = LOJAS }) {
  const contasFile = path.join(dataDir, 'lojas-contas.json'), cacheFile = path.join(dataDir, 'lojas-cache.json');
  let contas = null, cache = null, lendo = null, gravando = Promise.resolve();
  const uma = fsx.singleFlight();
  let loginAberto = false; // uma janela de login por vez, seja qual for a loja
  const ocupada = {}; // chave perfil/loja -> 'login' | 'lista'
  const abertas = {}; // sessões decifradas desta execução
  const pid = () => String(profileId() || 'p1');
  const loja = id => { if (!Object.prototype.hasOwnProperty.call(lojas, id)) throw new Error('Loja desconhecida.'); return lojas[id](); };
  const daConta = (p, id) => (contas[p] && contas[p][id]) || null;
  const doCache = (p, id) => (cache.listas[p] && cache.listas[p][id]) || null;
  const mesmoDia = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

  function carregar() {
    if (!lendo) lendo = Promise.all([fsx.readJson(contasFile, {}), fsx.readJson(cacheFile, {})]).then(([a, b]) => {
      contas = a && typeof a === 'object' && !Array.isArray(a) ? a : {};
      cache = { listas: (b && b.listas) || {}, catalogo: (b && b.catalogo) || {} };
    });
    return lendo;
  }
  const gravar = (file, dado) => {
    const copia = JSON.parse(JSON.stringify(dado));
    const p = gravando.then(() => fsx.writeJsonAtomic(file, copia));
    gravando = p.catch(e => log('[fork:lojas] não gravou', path.basename(file) + ':', e.message));
    return p;
  };
  const avisar = () => estado().then(onChanged).catch(e => log('[fork:lojas] aviso falhou:', e.message));

  const podeCifrar = () => { try { return !!(safeStorage && safeStorage.isEncryptionAvailable()); } catch (e) { log('[fork:lojas] cifra do Windows indisponível:', e.message); return false; } };
  function sessao(p, id) {
    const k = p + '/' + id, c = daConta(p, id);
    if (!c) return null;
    if (abertas[k]) return abertas[k];
    try { return (abertas[k] = JSON.parse(safeStorage.decryptString(Buffer.from(c.enc, 'base64')))); }
    catch (e) { log(`[fork:lojas] ${id}: sessão guardada não abriu:`, e.message); return null; } // outro usuário do Windows ou pasta copiada: entrar de novo
  }
  async function guardar(p, id, ses) {
    abertas[p + '/' + id] = ses;
    contas[p] = { ...contas[p], [id]: { enc: safeStorage.encryptString(JSON.stringify(ses)).toString('base64'), user: ses.user || '', expired: false } };
    await gravar(contasFile, contas);
  }

  async function estado() {
    await carregar();
    const p = pid(), stores = {}, owned = {};
    for (const id of Object.keys(lojas)) {
      const c = daConta(p, id), l = c && doCache(p, id);
      const games = (l && l.games) || [];
      stores[id] = { connected: !!c, user: (c && c.user) || '', expired: !!(c && c.expired), error: (c && c.error) || '', fetchedAt: (l && l.fetchedAt) || 0, count: games.length, busy: ocupada[p + '/' + id] || '' };
      // loja desligada em "Lojas de PC" não mostra os instalados; mostrar o resto como não instalado seria mentira
      owned[id] = enabled(id) ? games.map(({ ref, ...g }) => g) : [];
    }
    return { profile: p, stores, owned };
  }

  async function login(id) {
    const L = loja(id), p = pid(), k = p + '/' + id;
    if (loginAberto) return { ok: false, code: 'ocupado' };
    loginAberto = true;
    try {
      await carregar();
      if (!podeCifrar()) return { ok: false, code: 'sem-cifra' };
      ocupada[k] = 'login'; avisar();
      const code = await abrirLogin(L);
      if (!code) return { ok: false, code: 'cancelado' };
      const ses = await L.entrar(fetchFn, code);
      const antes = sessao(p, id);
      if (antes && antes.account !== ses.account && cache.listas[p]) delete cache.listas[p][id]; // outra conta: a lista antiga não é dela
      await guardar(p, id, ses);
    } catch (e) {
      log(`[fork:lojas] ${id}: login falhou:`, e.message);
      return { ok: false, code: e.code === 'expirou' ? 'recusado' : 'rede' };
    } finally { loginAberto = false; delete ocupada[k]; avisar(); }
    const r = await atualizar(id, { p });
    return { ok: true, count: r.count || 0, lista: r.ok };
  }

  // Lista de possuídos. Sem force, só a primeira vez do dia (D8). Falha de rede mantém a lista e a sessão.
  function atualizar(id, { force = true, p = pid() } = {}) {
    const L = loja(id), k = p + '/' + id;
    return uma(k, async () => {
      await carregar();
      const conta = daConta(p, id), l = doCache(p, id);
      if (!conta) return { ok: false, code: 'sem-conta' };
      if (!force && (conta.expired || (l && mesmoDia(l.fetchedAt, now())))) return { ok: true, cached: true, count: l ? l.games.length : 0 };
      ocupada[k] = 'lista'; avisar();
      // desconectou ou entrou de novo no meio do caminho: o que esta rodada trouxe não vale mais
      let minha = conta.enc;
      const vale = () => { const c = daConta(p, id); return !!c && c.enc === minha; };
      const renovar = async ses => {
        const nova = await L.renovar(fetchFn, ses);
        if (!vale()) return null;
        await guardar(p, id, nova);
        minha = daConta(p, id).enc;
        return nova;
      };
      try {
        let ses = sessao(p, id);
        if (!ses) throw Object.assign(new Error('sessão guardada não abriu'), { code: 'expirou' });
        let renovada = false;
        if (!(ses.until - now() > 120000)) { ses = await renovar(ses); renovada = true; }
        const listar = s => L.listar(fetchFn, s, cache.catalogo[id] || {}, log);
        let r = null;
        if (ses) {
          try { r = await listar(ses); }
          catch (e) { if (e.status !== 401 || renovada) throw e; ses = await renovar(ses); r = ses ? await listar(ses) : null; }
        }
        if (!r || !vale()) return { ok: false, code: 'cancelado' };
        r.games.sort((a, b) => a.title.localeCompare(b.title));
        cache.catalogo[id] = r.catalogo;
        cache.listas[p] = { ...cache.listas[p], [id]: { fetchedAt: now(), games: r.games } };
        const c = daConta(p, id);
        if (c.expired || c.error) { delete c.error; c.expired = false; await gravar(contasFile, contas); }
        await gravar(cacheFile, cache);
        return { ok: true, count: r.games.length };
      } catch (e) {
        log(`[fork:lojas] ${id}: lista não atualizada:`, e.message);
        const venceu = e.code === 'expirou' || e.status === 401;
        if (vale()) { const c = daConta(p, id); if (venceu) c.expired = true; c.error = venceu ? 'expirou' : 'rede'; await gravar(contasFile, contas).catch(() => {}); } // gravar já registra a falha
        return { ok: false, code: venceu ? 'expirou' : 'rede' };
      } finally { delete ocupada[k]; avisar(); }
    });
  }

  // D13: apaga a sessão e tira da Biblioteca os não instalados da loja
  async function desconectar(id) {
    loja(id);
    await carregar();
    const p = pid();
    delete abertas[p + '/' + id];
    if (contas[p]) delete contas[p][id];
    if (cache.listas[p]) delete cache.listas[p][id];
    await Promise.all([gravar(contasFile, contas), gravar(cacheFile, cache)]);
    avisar();
    return { ok: true };
  }

  // gameId vem da tela: só vale o que está na lista da própria conta, e o endereço é montado aqui
  async function instalar(gameId) {
    await carregar();
    const p = pid();
    for (const id of Object.keys(lojas)) {
      const l = daConta(p, id) && doCache(p, id), g = l && l.games.find(x => x.gameId === gameId);
      if (!g) continue;
      const L = loja(id), uri = L.instalar(g.ref);
      if (!uri) return { ok: false, code: 'jogo' };
      if (!temProtocolo(L.protocolo)) return { ok: false, code: 'sem-app', store: id };
      await openExternal(uri);
      return { ok: true, store: id };
    }
    return { ok: false, code: 'jogo' };
  }

  // Primeira abertura do dia e troca de perfil: cada loja falha sozinha
  async function conferir() {
    await carregar();
    avisar();
    await Promise.all(Object.keys(lojas).filter(id => daConta(pid(), id)).map(id => atualizar(id, { force: false })));
  }

  return { estado, login, atualizar, desconectar, instalar, conferir };
}

module.exports = { createLojasContas, IDS };
