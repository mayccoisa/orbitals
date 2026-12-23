'use strict';
// [FORK] Peças comuns das lojas de PC com conta (IMPORTAR-LOJAS-PLAN, fatias 3 a 5): pedido HTTP com limite de tempo
// e de tamanho, e os dois erros que mudam o que a tela mostra. Nada aqui registra token no log.
const fsx = require('../util/fsx');

const MAX_BODY = 12 * 1024 * 1024;
const erro = (code, msg) => Object.assign(new Error(msg), { code });
const expirou = loja => erro('expirou', `a sessão da ${loja} não vale mais`);

// JSON de um GET ou POST. Recusa com o status em e.status; quem chama decide se 400/401 quer dizer sessão vencida.
async function pedir(fetchFn, url, { headers, method, body, timeout = 15000 } = {}) {
  const res = await fetchFn(url, { method: method || 'GET', headers, body, redirect: 'manual', signal: AbortSignal.timeout(timeout) });
  // com a sessão vencida, a GOG manda para a página de login em vez de responder 401
  const status = res.status >= 300 && res.status < 400 ? 401 : res.status;
  if (!res.ok) throw Object.assign(erro('http', `resposta ${res.status} de ${new URL(url).hostname}`), { status });
  const buf = await fsx.readCapped(res, MAX_BODY);
  if (!buf) throw erro('grande', `resposta grande demais de ${new URL(url).hostname}`);
  return JSON.parse(buf.toString('utf8'));
}

// Endereço https de um dos domínios (ou subdomínio deles)
function noDominio(url, dominios) {
  try {
    const u = new URL(String(url || ''));
    return u.protocol === 'https:' && dominios.some(d => u.hostname === d || u.hostname.endsWith('.' + d));
  } catch { return false; }
}

module.exports = { pedir, erro, expirou, noDominio };
