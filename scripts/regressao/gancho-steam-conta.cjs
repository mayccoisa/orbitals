// Gancho do steam-conta.mjs (carregado com `electron -r`): a Steam é de mentira. O fetch do processo principal não sai
// deste PC (capas ainda podem ir à CDN, só com o número falso do jogo), nenhum steam:// é aberto, e global.__temSteam diz se o programa da Steam "existe".
const { app, shell } = require('electron');
global.__temSteam = true;
global.__abertos = [];
const JOGOS = ['Aurora Falsa', 'Bosque Falso', 'Cometa Falso', 'Duna Falsa', 'Eclipse Falso', 'Farol Falso'].map((name, i) => ({ appid: 99990301 + i, name, playtime_forever: i * 95 }));
const real = global.fetch;
global.fetch = async (url, op) => {
  const u = new URL(String((url && url.url) || url));
  if (u.hostname === '127.0.0.1') return real(url, op);
  if (u.hostname === 'api.steampowered.com' && /GetOwnedGames/.test(u.pathname)) return u.searchParams.get('key') === 'f'.repeat(32) ? new Response('', { status: 403 }) : new Response(JSON.stringify({ response: { game_count: JOGOS.length, games: JOGOS } }), { status: 200 });
  throw new TypeError('rede fechada no teste');
};
app.whenReady().then(() => {
  const nome = app.getApplicationNameForProtocol.bind(app);
  app.getApplicationNameForProtocol = p => (String(p).startsWith('steam:') ? (global.__temSteam ? 'Steam' : '') : nome(p));
  shell.openExternal = async u => { global.__abertos.push(String(u)); };
});
