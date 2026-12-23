'use strict';
// [FORK] Epic Games: login na página oficial, lista de jogos da conta e o endereço de instalar no Epic Launcher.
// A Epic não tem API pública de biblioteca: é o caminho do Heroic, do Legendary e do Playnite, com o identificador do
// próprio Epic Launcher (público nesses projetos; não é segredo de ninguém). Pode mudar sem aviso, e a loja falha sozinha.
const fsx = require('../util/fsx');
const { pedir, erro, expirou, noDominio } = require('./comum');

const CLIENT = '34a02cf8f4414e29b15921876da36f9a';
const BASIC = 'Basic ' + Buffer.from(CLIENT + ':daafbccc737745039dffe53d94fc76cf').toString('base64');
const TOKEN_URL = 'https://account-public-service-prod03.ol.epicgames.com/account/api/oauth/token';
const LIB = 'https://library-service.live.use1a.on.epicgames.com/library/api/public/';
const CATALOG = 'https://catalog-public-service-prod06.ol.epicgames.com/catalog/api/shared/namespace/';
const VOLTA = `https://www.epicgames.com/id/api/redirect?clientId=${CLIENT}&responseType=code`;
const LOGIN = 'https://www.epicgames.com/id/login?redirectUrl=' + encodeURIComponent(VOLTA);
const PARTE = /^[\w.-]{1,80}$/; // namespace, item e app entram num endereço

const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'game'; // igual ao main/pcgames.js

// A Epic devolve o código no corpo da página de volta, como JSON; só ela é lida
const lerPagina = url => { try { const u = new URL(url); return u.origin === 'https://www.epicgames.com' && u.pathname === '/id/api/redirect'; } catch { return false; } };
function codigo(url, texto) {
  if (!lerPagina(url)) return '';
  try { const c = JSON.parse(texto).authorizationCode; return /^[a-f0-9]{32}$/i.test(c || '') ? c : ''; } catch { return ''; }
}

async function token(fetchFn, campos) {
  let j;
  try {
    j = await pedir(fetchFn, TOKEN_URL, { method: 'POST', headers: { Authorization: BASIC, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ ...campos, token_type: 'eg1' }).toString() });
  } catch (e) { throw e.status === 400 || e.status === 401 || e.status === 403 ? expirou('Epic') : e; }
  if (!j.access_token || !j.refresh_token || !PARTE.test(j.account_id || '')) throw erro('resposta', 'a Epic respondeu sem a sessão');
  return { access: j.access_token, refresh: j.refresh_token, until: Date.parse(j.expires_at) || 0, account: j.account_id, user: String(j.displayName || '').slice(0, 80) };
}

const capa = imgs => {
  const de = tipo => (imgs || []).find(i => i && i.type === tipo && noDominio(i.url, ['epicgames.com', 'unrealengine.com']));
  const i = de('DieselGameBoxTall') || de('OfferImageTall');
  return i ? i.url + (i.url.includes('?') ? '&' : '?') + 'h=720&quality=medium&resize=1&w=540' : '';
};

// Ficha do catálogo → o que a Biblioteca guarda. null: não é jogo de PC (DLC, motor, plugin, só Mac ou Android).
function ficha(item) {
  if (!item || !item.title) return null;
  const cats = (item.categories || []).map(c => String((c && c.path) || ''));
  if (!cats.includes('games') || cats.some(c => c === 'addons' || c.startsWith('addons/')) || item.mainGameItem) return null;
  const plats = (item.releaseInfo || []).flatMap(r => (r && r.platform) || []).map(String);
  if (plats.length && !plats.some(p => /^win/i.test(p))) return null;
  return { title: String(item.title).trim().slice(0, 200), coverUrl: capa(item.keyImages) };
}

// catalogo: { [item]: ficha | null } de antes; só o que falta é pedido. Devolve a lista e o catálogo atualizado.
async function listar(fetchFn, ses, catalogo, log) {
  const headers = { Authorization: 'bearer ' + ses.access };
  const itens = new Map();
  let cursor = '';
  for (let pag = 0; pag < 60; pag++) {
    const j = await pedir(fetchFn, `${LIB}items?includeMetadata=true${cursor ? '&cursor=' + encodeURIComponent(cursor) : ''}`, { headers });
    for (const r of j.records || []) {
      if (!r || r.namespace === 'ue' || ![r.appName, r.namespace, r.catalogItemId].every(x => PARTE.test(x || ''))) continue;
      itens.set(r.appName, r);
    }
    cursor = (j.responseMetadata && j.responseMetadata.nextCursor) || '';
    if (!cursor) break;
  }
  const cat = { ...catalogo };
  await fsx.mapLimit([...itens.values()].filter(r => !(r.catalogItemId in cat)), 6, async r => {
    try {
      const j = await pedir(fetchFn, `${CATALOG}${r.namespace}/bulk/items?id=${r.catalogItemId}&country=US&locale=en-US&includeMainGameDetails=true`, { headers });
      cat[r.catalogItemId] = ficha(j[r.catalogItemId]);
    } catch (e) { log('[fork:lojas] epic: ficha não lida, fica para a próxima:', e.message); }
  });
  let horas = new Map();
  try {
    const h = await pedir(fetchFn, `${LIB}playtime/account/${ses.account}/all`, { headers });
    horas = new Map((Array.isArray(h) ? h : []).map(x => [x && x.artifactId, Math.round((Number(x && x.totalTime) || 0) / 60)]));
  } catch (e) { log('[fork:lojas] epic: horas não lidas:', e.message); }
  const games = [];
  for (const r of itens.values()) {
    const f = cat[r.catalogItemId];
    if (f) games.push({ gameId: 'epic-' + slug(r.appName), title: f.title, coverUrl: f.coverUrl, minutes: horas.get(r.appName) || 0, ref: `${r.namespace}:${r.catalogItemId}:${r.appName}` });
  }
  return { games, catalogo: cat };
}

module.exports = {
  id: 'epic', nome: 'Epic Games', LOGIN, lerPagina, codigo, ficha, listar,
  entrar: (f, code) => token(f, { grant_type: 'authorization_code', code }),
  renovar: (f, ses) => token(f, { grant_type: 'refresh_token', refresh_token: ses.refresh }),
  instalar: ref => (String(ref).split(':').length === 3 && String(ref).split(':').every(x => PARTE.test(x)) ? `com.epicgames.launcher://apps/${encodeURIComponent(ref)}?action=install` : ''),
  protocolo: 'com.epicgames.launcher'
};
