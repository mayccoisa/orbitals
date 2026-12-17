'use strict';

// [FORK] Amigos da Steam no Console (fatia A).
// Lê a lista de amigos pela Web API da Steam (ISteamUser/GetFriendList e GetPlayerSummaries),
// reusando o SteamID e a chave que o steam-downloads já guarda cifrada. Consulta a cada 60 s
// só enquanto o app está aberto, com cache em memória. Erro de rede nunca derruba nada: o
// último estado bom continua valendo. A chave nunca vai para log.

const API = 'https://api.steampowered.com/ISteamUser';
const BATCH = 100;
const DEFAULT_INTERVAL = 60 * 1000;

// personastate da Steam: 0 offline, 1 online, 2 ocupado, 3 ausente, 4 soneca,
// 5 quer trocar, 6 quer jogar.
const PERSONA = { 0: 'offline', 1: 'online', 2: 'ocupado', 3: 'ausente', 4: 'ausente', 5: 'online', 6: 'online' };
const RANK = { jogando: 0, online: 1, ocupado: 1, ausente: 2, offline: 3 };

function steamCapsule(appid) {
  return appid ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${appid}/library_600x900.jpg` : '';
}

function normalizeFriend(raw, opts = {}) {
  if (!raw || typeof raw !== 'object' || !raw.steamid) return null;
  const persona = Number(raw.personastate) || 0;
  const appid = raw.gameid ? String(raw.gameid).replace(/\D+/g, '') : '';
  const gameName = String(raw.gameextrainfo || '').trim();
  const playing = !!(appid || gameName);
  const estado = playing ? 'jogando' : (PERSONA[persona] || 'online');
  const localCover = appid && typeof opts.findLocalCover === 'function' ? (opts.findLocalCover(appid) || '') : '';
  return {
    steamid: String(raw.steamid),
    nome: String(raw.personaname || '').trim() || 'Amigo da Steam',
    avatar: String(raw.avatarfull || raw.avatarmedium || raw.avatar || ''),
    estado,
    jogo: playing ? { nome: gameName, appid, capa: localCover || steamCapsule(appid) } : null
  };
}

function sortFriends(list) {
  return (list || []).filter(Boolean).slice().sort((a, b) => {
    const r = (RANK[a.estado] ?? 3) - (RANK[b.estado] ?? 3);
    if (r) return r;
    return a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' });
  });
}

function buildState(friends, extra = {}) {
  const sorted = sortFriends(friends);
  const online = sorted.filter(f => f.estado !== 'offline').length;
  return { status: 'ok', friends: sorted, online, total: sorted.length, updatedAt: Date.now(), ...extra };
}

// [FORK] Fatia B: transições que viram aviso. A primeira leitura (prev sem lista ok) não gera nada.
// "online": estava offline (ou não aparecia) e agora está online, ocupado ou ausente sem jogo.
// "jogando": não estava jogando e agora está (de offline direto para jogando vale só este).
function diffFriends(prev, next) {
  if (!prev || prev.status !== 'ok' || !next || next.status !== 'ok') return [];
  const before = new Map((prev.friends || []).map(f => [f.steamid, f]));
  const out = [];
  for (const f of next.friends || []) {
    const was = before.get(f.steamid);
    const wasEstado = was ? was.estado : 'offline';
    if (f.estado === 'jogando' && wasEstado !== 'jogando') out.push({ type: 'jogando', friend: f });
    else if (f.estado !== 'offline' && f.estado !== 'jogando' && wasEstado === 'offline') out.push({ type: 'online', friend: f });
  }
  return out;
}

// Filtro das Configurações (Notificações > Amigos): cada tipo liga e desliga; "só favoritos" restringe.
function filterFriendEvents(events, settings = {}) {
  const favs = new Set((settings.friendsFavorites || []).map(String));
  return (events || []).filter(ev => {
    if (ev.type === 'online' && settings.friendsOnline === false) return false;
    if (ev.type === 'jogando' && settings.friendsPlaying === false) return false;
    if (settings.friendsFavoritesOnly && !favs.has(String(ev.friend && ev.friend.steamid))) return false;
    return true;
  });
}

const normTitle = v => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');

// Bloco "Amigos jogando" do Guia: até 3, quem joga o jogo aberto primeiro (chip "No seu jogo").
// Sem chave, sem lista ou sem ninguém jogando: show false e o bloco não aparece.
function guideBlock(state, game = {}) {
  const none = { show: false, label: '', friends: [] };
  if (!state || state.status !== 'ok') return none;
  const playing = (state.friends || []).filter(f => f.estado === 'jogando' && f.jogo);
  if (!playing.length) return none;
  const appid = String(game.appid || ((String(game.gameId || '').match(/^steam[-_:](\d+)$/i) || [])[1]) || '');
  const title = normTitle(game.title);
  const same = f => !!((appid && f.jogo.appid === appid) || (title && normTitle(f.jogo.nome) === title));
  const list = playing.map((f, i) => ({ ...f, noSeuJogo: same(f), _i: i }))
    .sort((a, b) => (b.noSeuJogo - a.noSeuJogo) || (a._i - b._i))
    .slice(0, 3)
    .map(({ _i, ...f }) => f);
  return { show: true, label: `${state.online} de ${state.total} online`, friends: list };
}

function createSteamFriendsManager(opts = {}) {
  const getCredentials = typeof opts.getCredentials === 'function' ? opts.getCredentials : async () => null;
  const fetchImpl = opts.fetch || (typeof fetch === 'function' ? fetch : null);
  const onChanged = typeof opts.onChanged === 'function' ? opts.onChanged : () => {};
  const onEvents = typeof opts.onEvents === 'function' ? opts.onEvents : () => {};
  const log = typeof opts.log === 'function' ? opts.log : () => {};
  const intervalMs = Math.max(15000, Number(opts.intervalMs) || DEFAULT_INTERVAL);
  const findLocalCover = opts.findLocalCover;
  // [FORK] sem chave da Web API neste aparelho, os amigos vêm pela conta do Orbitals (o Worker usa a chave dele):
  // viaConta() devolve { players } da Steam, { motivo } quando não deu, ou null sem conta vinculada
  const viaConta = typeof opts.viaConta === 'function' ? opts.viaConta : null;

  let state = { status: 'carregando', friends: [], online: 0, total: 0, updatedAt: 0 };
  let timer = null;
  let busy = null;
  let lastSig = '';

  async function getJson(url) {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(8000) });
    if (!res || !res.ok) {
      const err = new Error(`HTTP ${res ? res.status : '?'}`);
      err.status = res ? res.status : 0;
      throw err;
    }
    return res.json();
  }

  function publish(next) {
    const prev = state;
    state = next;
    // Avisos só a partir da segunda leitura ok; erro de rede no meio mantém o último ok (não publica).
    const events = diffFriends(prev, next);
    if (events.length) { try { onEvents(events, state); } catch (e) { log('[fork:steam-friends] onEvents falhou:', e.message); } }
    const sig = JSON.stringify([next.status, next.friends.map(f => [f.steamid, f.estado, f.jogo && f.jogo.appid, f.nome, f.avatar])]);
    if (sig === lastSig) return;
    lastSig = sig;
    try { onChanged(state); } catch (e) { log('[fork:steam-friends] onChanged falhou:', e.message); }
  }

  async function refresh() {
    if (busy) return busy;
    busy = (async () => {
      let creds = null;
      try { creds = await getCredentials(); } catch { creds = null; }
      if (!creds || !creds.apiKey || !creds.steamId) {
        let conta = null;
        if (viaConta) { try { conta = await viaConta(); } catch (e) { conta = { motivo: 'erro', erro: e && e.message }; } }
        if (conta && Array.isArray(conta.players)) {
          publish(buildState(conta.players.map(p => normalizeFriend(p, { findLocalCover }))));
          return state;
        }
        // só o perfil privado muda a tela; falha de rede ou da conta mantém o cartão da chave, que orienta
        if (conta && conta.motivo === 'perfil-privado') {
          if (state.status !== 'ok') publish({ status: 'privado', friends: [], online: 0, total: 0, updatedAt: Date.now() });
          return state;
        }
        if (conta && conta.motivo && conta.motivo !== 'sem-steamid') {
          log('[fork:steam-friends] amigos pela conta falharam:', conta.motivo);
          if (state.status === 'ok') return state; // falha passageira: mantém a última lista boa
        }
        publish({ status: 'sem-chave', friends: [], online: 0, total: 0, updatedAt: Date.now() });
        return state;
      }
      if (!fetchImpl) return state;
      const key = encodeURIComponent(creds.apiKey);
      try {
        const list = await getJson(`${API}/GetFriendList/v1/?key=${key}&steamid=${encodeURIComponent(creds.steamId)}&relationship=friend`);
        const ids = ((list && list.friendslist && list.friendslist.friends) || []).map(f => f && f.steamid).filter(Boolean);
        const players = [];
        for (let i = 0; i < ids.length; i += BATCH) {
          const chunk = ids.slice(i, i + BATCH).join(',');
          const js = await getJson(`${API}/GetPlayerSummaries/v2/?key=${key}&steamids=${chunk}`);
          players.push(...((js && js.response && js.response.players) || []));
        }
        publish(buildState(players.map(p => normalizeFriend(p, { findLocalCover }))));
      } catch (e) {
        // Perfil privado devolve 401 no GetFriendList; rede fora ou limite da Steam também caem aqui.
        // Mantém o último estado bom e só marca o erro.
        log('[fork:steam-friends] consulta falhou:', e && e.status ? `HTTP ${e.status}` : (e && e.name) || 'erro');
        if (state.status !== 'ok') publish({ status: 'erro', friends: [], online: 0, total: 0, updatedAt: Date.now() });
      }
      return state;
    })().finally(() => { busy = null; });
    return busy;
  }

  function start() {
    if (timer) return;
    refresh();
    timer = setInterval(() => { refresh(); }, intervalMs);
    if (timer && typeof timer.unref === 'function') timer.unref();
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  async function getState(o = {}) {
    if (o.force || state.status === 'carregando') await refresh();
    return state;
  }

  return { start, stop, refresh, getState, dispose: stop };
}

module.exports = { createSteamFriendsManager, normalizeFriend, sortFriends, buildState, steamCapsule, diffFriends, filterFriendEvents, guideBlock };
