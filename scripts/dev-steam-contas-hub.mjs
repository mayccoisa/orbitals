// Servidor de mentira da Steam na conta (contrato de /api/device/steam/conta, STEAM-CONTAS-NUVEM-PLAN). Usado pelo
// ambiente de teste (dev-steam-contas.mjs) e pelo roteiro (regressao/steam-conta.mjs). Só 127.0.0.1 e só na memória.
import http from 'node:http';

export const HUB = 'pnh_teste_local_pc_0000000000000000';
export async function servidor() {
  const c = { steamId: '', chave: '', chaveEm: '', recusar: false, puts: [] };
  const srv = http.createServer((req, res) => {
    let corpo = '';
    req.on('data', d => { corpo += d; }).on('end', () => {
      const rota = req.url.split('?')[0];
      let status = 404, dado = { erro: 'rota desconhecida' };
      if (req.headers['x-device-key'] !== HUB) { status = 401; dado = { erro: 'chave' }; }
      else if (rota === '/api/device/steam/conta' && req.method === 'GET') { status = 200; dado = { steamId: c.steamId, chave: c.chave, chaveEm: c.chaveEm }; }
      else if (rota === '/api/device/steam/conta' && req.method === 'PUT') {
        const p = JSON.parse(corpo); c.puts.push(Object.keys(p).join());
        if (p.chave && c.recusar) { status = 422; dado = { erro: 'recusada' }; }
        else { if (p.steamId) c.steamId = p.steamId; if (p.chave) { c.chave = p.chave; c.chaveEm = new Date().toISOString(); } status = 200; dado = { ok: true, chaveEm: p.chave ? c.chaveEm : undefined }; }
      } else if (rota === '/api/device/steam/conta/chave' && req.method === 'DELETE') { c.chave = c.chaveEm = ''; status = 200; dado = { ok: true }; }
      else if (/\/(push|pull)$/.test(rota)) { status = 200; dado = { ok: true, jogos: 0, sessoes: [], aparelhos: [], cursor: '', temMais: false }; }
      res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(dado));
    });
  });
  await new Promise(f => srv.listen(0, '127.0.0.1', f));
  return { c, url: `http://127.0.0.1:${srv.address().port}`, fechar: () => { srv.closeAllConnections(); srv.close(); } };
}
