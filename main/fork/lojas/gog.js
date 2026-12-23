'use strict';
// [FORK] GOG: mesmo molde da Epic. O identificador é o do GOG Galaxy, público na documentação aberta da comunidade
// (gogapidocs) e usado pelo Heroic e pelo Playnite. Instalar abre a página do jogo no GOG Galaxy.
const fsx = require('../util/fsx');
const { pedir, erro, expirou, noDominio } = require('./comum');

const CLIENT = '46899977096215655';
const SECRET = '9d85c43b1482497dbbce61f6e4aa173a433796eeae2ca8c5f6129f2dc4de46d9';
const VOLTA = 'https://embed.gog.com/on_login_success?origin=client';
const LOGIN = `https://auth.gog.com/auth?client_id=${CLIENT}&redirect_uri=${encodeURIComponent(VOLTA)}&response_type=code&layout=galaxy`;

function codigo(url) {
  try {
    const u = new URL(url);
    const c = u.origin === 'https://embed.gog.com' && u.pathname === '/on_login_success' ? u.searchParams.get('code') : '';
    return /^[\w-]{20,400}$/.test(c || '') ? c : '';
  } catch { return ''; }
}

async function token(fetchFn, campos, user) {
  let j;
  try { j = await pedir(fetchFn, 'https://auth.gog.com/token?' + new URLSearchParams({ client_id: CLIENT, client_secret: SECRET, ...campos })); }
  catch (e) { throw e.status === 400 || e.status === 401 || e.status === 403 ? expirou('GOG') : e; }
  if (!j.access_token || !j.refresh_token) throw erro('resposta', 'a GOG respondeu sem a sessão');
  return { access: j.access_token, refresh: j.refresh_token, until: Date.now() + (Number(j.expires_in) || 0) * 1000, account: String(j.user_id || ''), user: user || '' };
}
async function entrar(fetchFn, code) {
  const ses = await token(fetchFn, { grant_type: 'authorization_code', code, redirect_uri: VOLTA });
  const eu = await pedir(fetchFn, 'https://embed.gog.com/userData.json', { headers: { Authorization: 'Bearer ' + ses.access } }).catch(() => null); // só o nome mostrado na tela
  return { ...ses, user: String((eu && eu.username) || '').slice(0, 80) };
}

const capa = g => {
  const u = String((g && g.game && g.game.vertical_cover && g.game.vertical_cover.url_format) || '').replace('{formatter}', '_glx_vertical_cover').replace('{ext}', 'webp');
  return noDominio(u, ['images.gog.com']) ? u : '';
};

async function listar(fetchFn, ses, catalogo, log) {
  const headers = { Authorization: 'Bearer ' + ses.access };
  const donos = new Map();
  for (let pag = 1, total = 1; pag <= total && pag <= 100; pag++) {
    const j = await pedir(fetchFn, `https://embed.gog.com/account/getFilteredProducts?mediaType=1&page=${pag}`, { headers });
    total = Number(j.totalPages) || 1;
    for (const p of j.products || []) {
      const id = String((p && p.id) || '');
      if (!/^\d{1,12}$/.test(id) || !p.title || p.isGame === false || p.isHidden || (p.worksOn && p.worksOn.Windows === false)) continue;
      donos.set(id, String(p.title).trim().slice(0, 200));
    }
  }
  const cat = { ...catalogo };
  await fsx.mapLimit([...donos.keys()].filter(id => !(id in cat)), 6, async id => {
    try { cat[id] = { coverUrl: capa(await pedir(fetchFn, `https://gamesdb.gog.com/platforms/gog/external_releases/${id}`)) }; }
    catch (e) { if (e.status === 404) cat[id] = { coverUrl: '' }; else log('[fork:lojas] gog: capa não lida, fica para a próxima:', e.message); }
  });
  return { games: [...donos].map(([id, title]) => ({ gameId: 'gog-' + id, title, coverUrl: (cat[id] && cat[id].coverUrl) || '', minutes: 0, ref: id })), catalogo: cat };
}

module.exports = {
  id: 'gog', nome: 'GOG', LOGIN, lerPagina: () => false, codigo, listar, entrar,
  renovar: (f, ses) => token(f, { grant_type: 'refresh_token', refresh_token: ses.refresh }, ses.user),
  instalar: ref => (/^\d{1,12}$/.test(String(ref)) ? `goggalaxy://openGameView/${ref}` : ''),
  protocolo: 'goggalaxy'
};
