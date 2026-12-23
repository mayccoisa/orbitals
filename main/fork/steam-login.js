'use strict';
// [FORK] Entrar na Steam por QR, uma conta por perfil do Orbitals (docs/STEAM-QR-PLAN.md, fatia 1).
// A pessoa escaneia o QR no app da Steam e aprova; a Steam devolve um acesso longo (~212 dias), que vale como senha.
// Regras de segurança do plano:
//   - o acesso nunca sai deste processo: a tela recebe só o desenho do QR, o estado e o fim do Steam ID;
//   - em disco, só cifrado (safeStorage). Sem cifra não grava: vale até fechar o app (temporaria: true);
//   - o acesso curto vai na URL (a Steam recusa no cabeçalho), então nenhum erro ou log leva URL, só rota e código;
//   - rede só para os três endereços de HOSTS, em https e sem seguir redirecionamento.
// <dataDir>/steam-login.json: { version: 1, contas: { p1: { steamId, acesso, expira, desde, expirada } } }
const crypto = require('crypto');
const fsp = require('fs/promises');
const path = require('path');
const fsx = require('./util/fsx');

const API = 'https://api.steampowered.com';
const HOSTS = new Set(['api.steampowered.com', 'login.steampowered.com', 'store.steampowered.com']);
const LOJA = 'https://store.steampowered.com';
const TIPO_WEB = '2'; // EAuthTokenPlatformType.WebBrowser: o acesso mais fraco que lista jogos e família
const APARELHO = 'Orbitals Game';
const PERFIL_RE = /^p\d{1,4}$/;
const STEAMID_RE = /^\d{17}$/;
const PRAZO_MS = 10 * 60e3;     // tempo total com a janela esperando
const MAX_CODIGOS = 6;          // QRs gerados por tentativa
const MAX_FALHAS = 6;           // consultas seguidas sem rede antes de desistir
const FOLGA_MS = 10 * 60e3;     // renova o acesso curto antes de vencer
const MAX_CORPO = 512 * 1024;
// EResult que quer dizer "este acesso não vale mais": senha trocada, revogado, vencido. O resto é passageiro.
const RECUSA = new Set([5, 15, 26, 27]);

const falha = (codigo, rota, extra) => Object.assign(new Error(`Steam: ${rota} falhou (${extra || codigo})`), { codigo });

// só lê o conteúdo do acesso (dono e validade); quem confere a assinatura é a Steam
function lerAcesso(token) {
  try {
    const c = JSON.parse(Buffer.from(String(token).split('.')[1], 'base64url').toString('utf8'));
    return { steamId: STEAMID_RE.test(String(c.sub)) ? String(c.sub) : '', expira: Number(c.exp) > 0 ? Number(c.exp) * 1000 : 0 };
  } catch { return { steamId: '', expira: 0 }; } // não é um acesso legível: quem chama trata como inválido
}

function dormir(ms, signal) {
  return new Promise(ok => {
    if (signal.aborted) { ok(); return; }
    const fim = () => { clearTimeout(id); signal.removeEventListener('abort', fim); ok(); };
    const id = setTimeout(fim, ms);
    signal.addEventListener('abort', fim);
  });
}

function limparContas(raw) {
  const contas = {};
  const src = raw && typeof raw === 'object' && raw.contas && typeof raw.contas === 'object' ? raw.contas : {};
  for (const id of Object.keys(src)) {
    const c = src[id];
    if (!PERFIL_RE.test(id) || !c || !STEAMID_RE.test(String(c.steamId)) || typeof c.acesso !== 'string' || !c.acesso) continue;
    contas[id] = { steamId: String(c.steamId), acesso: c.acesso, expira: Number(c.expira) || 0, desde: Number(c.desde) || 0, expirada: c.expirada === true };
  }
  return contas;
}

function createSteamLogin(opts = {}) {
  const arquivo = path.join(opts.dataDir, 'steam-login.json');
  const safeStorage = opts.safeStorage || null;
  const fetchFn = opts.fetch || ((...a) => globalThis.fetch(...a));
  const qrSvg = opts.qrSvg;
  const perfilAtivo = opts.perfilAtivo; // async () => 'p1'
  const aoEntrar = opts.aoEntrar || (async () => null); // depois de gravar: busca a lista e devolve quantos jogos
  const aoSair = opts.aoSair || (async () => {});
  const onChanged = opts.onChanged || (() => {});
  const log = opts.log || (() => {});
  const agora = opts.now || Date.now;
  const esperar = opts.esperar || dormir;

  let contas = null;            // id do perfil -> conta gravada
  let carregando = null;
  let gravando = Promise.resolve();
  const memoria = new Map();    // id do perfil -> { steamId, longo, expira }: sem cifra, só nesta sessão
  const legiveis = new Map();   // id do perfil -> acesso cifrado que este Windows já provou abrir
  const curtos = new Map();     // id do perfil -> { token, expira }
  const renovando = new Map();  // id do perfil -> Promise
  let fluxo = null;             // a espera do QR em andamento (uma por vez)
  let qr = { fase: 'parado' };
  let seq = 0;                  // ordem dos estados: resposta e aviso podem chegar trocados à tela

  /* ---------- disco e cifra ---------- */
  const temCifra = () => { try { return !!(safeStorage && safeStorage.isEncryptionAvailable()); } catch (e) { log('[fork:steam-login] cifra indisponível:', e.message); return false; } };
  function carregar() {
    if (contas) return Promise.resolve(contas);
    carregando = carregando || lerArquivo().then(raw => { contas = limparContas(raw); return contas; }).finally(() => { carregando = null; });
    return carregando;
  }
  // Arquivo presente que não dá para ler: erro, e nada é gravado por cima (apagaria o login dos outros perfis).
  // Ilegível por dentro: fica guardado ao lado.
  async function lerArquivo() {
    let texto;
    try { texto = await fsp.readFile(arquivo, 'utf8'); }
    catch (e) { if (e.code === 'ENOENT') return null; throw falha('disco', 'contas', e.code || 'disco'); }
    try { return JSON.parse(texto); }
    catch {
      const ao = `${arquivo}.ilegivel-${agora()}`;
      await fsp.rename(arquivo, ao);
      log('[fork:steam-login] steam-login.json ilegível, guardado em', path.basename(ao));
      return null;
    }
  }
  function gravar() {
    const copia = JSON.parse(JSON.stringify({ version: 1, contas }));
    const vez = gravando.then(() => fsx.writeJsonAtomic(arquivo, copia, true));
    gravando = vez.catch(e => log('[fork:steam-login] steam-login.json não gravado:', e.message));
    return vez;
  }
  function longoDe(perfil) {
    const m = memoria.get(perfil);
    if (m) return m.longo;
    const c = contas[perfil];
    if (!c || !temCifra()) return '';
    try { return safeStorage.decryptString(Buffer.from(c.acesso, 'base64')); }
    catch (e) { log('[fork:steam-login] acesso ilegível neste Windows:', e.message); return ''; }
  }
  // chamado a cada leitura de downloads: decifra uma vez por acesso gravado
  function abre(perfil) {
    const cifrado = contas[perfil] && contas[perfil].acesso;
    if (cifrado && legiveis.get(perfil) === cifrado) return true;
    if (!longoDe(perfil)) return false;
    legiveis.set(perfil, cifrado);
    return true;
  }
  const contaDe = perfil => memoria.get(perfil) || contas[perfil] || null;
  const vencida = (perfil, c) => c.expirada === true || (c.expira > 0 && c.expira <= agora()) || (!memoria.has(perfil) && !abre(perfil));

  /* ---------- rede ---------- */
  async function pedir(url, rota, init = {}) {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !HOSTS.has(u.hostname)) throw falha('endereco', rota, 'endereço recusado');
    let res;
    try { res = await fetchFn(url, { redirect: 'error', signal: AbortSignal.timeout(15000), ...init }); }
    catch (e) { throw falha('rede', rota, (e && e.name) || 'rede'); } // o e.message pode citar a URL
    return res;
  }
  async function corpo(res, rota) {
    try { return JSON.parse((await fsx.readCapped(res, MAX_CORPO)).toString('utf8')); }
    catch { throw falha('resposta', rota, `HTTP ${res.status}, resposta ilegível`); }
  }
  async function chamar(metodo, campos) {
    const rota = `IAuthenticationService/${metodo}`;
    const res = await pedir(`${API}/${rota}/v1/`, rota, { method: 'POST', body: new URLSearchParams(campos) });
    const er = Number(res.headers.get('x-eresult')) || 0;
    if (res.status >= 500 || res.status === 429) throw falha('rede', rota, `HTTP ${res.status}`);
    if (!res.ok || (er && er !== 1)) throw Object.assign(falha('recusado', rota, `HTTP ${res.status}, resultado ${er}`), { eresult: er });
    return (await corpo(res, rota)).response || {};
  }

  // Acesso longo -> acesso curto (1 dia), pelo mesmo caminho do login web da Steam.
  async function renovar(longo, steamId) {
    const form = new FormData();
    form.set('nonce', longo); form.set('sessionid', crypto.randomBytes(12).toString('hex')); form.set('redir', `${LOJA}/login/?redir=`);
    const rota = 'finalizelogin';
    const res = await pedir('https://login.steampowered.com/jwt/finalizelogin', rota, { method: 'POST', body: form, headers: { Origin: LOJA, Referer: `${LOJA}/` } });
    if (res.status >= 500 || res.status === 429) throw falha('rede', rota, `HTTP ${res.status}`);
    const j = await corpo(res, rota);
    if (!j || !Array.isArray(j.transfer_info)) {
      const er = Number(j && j.error) || 0;
      throw falha(RECUSA.has(er) ? 'expirada' : 'resposta', rota, `HTTP ${res.status}, resultado ${er}`);
    }
    const alvo = j.transfer_info.find(x => { try { return new URL(x.url).origin === LOJA; } catch { return false; } }); // url torta: não é a loja
    if (!alvo) throw falha('resposta', rota, 'sem destino da loja');
    const passo = new FormData();
    for (const [k, v] of Object.entries(alvo.params || {})) passo.set(k, String(v));
    passo.set('steamID', steamId);
    const r2 = await pedir(alvo.url, 'settoken', { method: 'POST', body: passo });
    const cookie = r2.headers.getSetCookie().find(c => c.startsWith('steamLoginSecure='));
    const token = cookie ? decodeURIComponent(cookie.split(';')[0].slice('steamLoginSecure='.length)).split('||')[1] || '' : '';
    if (!token) throw falha('resposta', 'settoken', `HTTP ${r2.status}, sem acesso`);
    return token;
  }

  async function marcarExpirada(perfil) {
    curtos.delete(perfil);
    const m = memoria.get(perfil);
    if (m) m.expirada = true;
    if (contas[perfil] && !contas[perfil].expirada) { contas[perfil].expirada = true; await gravar().catch(() => {}); } // gravar já registrou a falha
    avisar();
  }

  function acessoCurto(perfil) {
    const c = curtos.get(perfil);
    if (c && c.expira - agora() > FOLGA_MS) return Promise.resolve(c.token);
    if (!renovando.has(perfil)) {
      renovando.set(perfil, (async () => {
        const conta = contaDe(perfil);
        if (!conta) throw falha('sem-conta', 'acesso');
        const longo = longoDe(perfil);
        // sem conseguir decifrar não grava "vencida": pode ser só a cifra do Windows fora do ar agora
        if (!longo || vencida(perfil, conta)) throw falha('expirada', 'acesso');
        let token;
        try { token = await renovar(longo, conta.steamId); }
        catch (e) { if (e.codigo === 'expirada' && longoDe(perfil) === longo) await marcarExpirada(perfil); throw e; }
        if (longoDe(perfil) !== longo) throw falha('sem-conta', 'acesso'); // saiu ou trocou de conta durante a renovação
        curtos.set(perfil, { token, expira: lerAcesso(token).expira });
        return token;
      })().finally(() => renovando.delete(perfil)));
    }
    return renovando.get(perfil);
  }

  // fn(acesso) fala com a Steam e devolve a Response. 401 = acesso curto recusado: renova uma vez e repete.
  async function comAcesso(perfil, fn) {
    await carregar();
    const res = await fn(await acessoCurto(perfil));
    if (res.status !== 401) return res;
    curtos.delete(perfil);
    return fn(await acessoCurto(perfil));
  }

  /* ---------- estado para a tela ---------- */
  async function getState() {
    await carregar();
    const perfil = await perfilAtivo();
    const c = contaDe(perfil);
    return {
      seq: ++seq,
      perfil,
      conectada: !!c,
      expirada: !!c && vencida(perfil, c),
      temporaria: memoria.has(perfil),
      fimSteamId: c ? c.steamId.slice(-4) : '',
      qr: fluxo && fluxo.perfil !== perfil ? { fase: 'parado' } : { ...qr }
    };
  }
  function avisar() { getState().then(onChanged).catch(e => log('[fork:steam-login] aviso à tela falhou:', e.message)); }
  const mostrar = (f, patch) => { if (fluxo !== f) return; qr = { ...qr, ...patch }; avisar(); };

  // Quem pede a lista (steam-downloads): a conta do perfil, sem nenhum acesso junto.
  async function conta(perfil) {
    await carregar();
    const c = contaDe(perfil);
    return c ? { steamId: c.steamId, expirada: vencida(perfil, c) } : null;
  }

  /* ---------- a espera do QR ---------- */
  async function guardar(perfil, longo) {
    const { steamId, expira } = lerAcesso(longo);
    if (!steamId) throw falha('resposta', 'login', 'acesso sem dono');
    const tinha = !!contaDe(perfil), anterior = tinha ? longoDe(perfil) : '';
    curtos.delete(perfil);
    if (temCifra()) {
      const antes = contas[perfil];
      contas[perfil] = { steamId, acesso: safeStorage.encryptString(longo).toString('base64'), expira, desde: agora(), expirada: false };
      try { await gravar(); }
      catch (e) { if (antes) contas[perfil] = antes; else delete contas[perfil]; throw falha('disco', 'login', e.code || 'disco'); }
      memoria.delete(perfil);
    } else {
      log('[fork:steam-login] sem cifra neste Windows: a conta vale só até fechar o app');
      memoria.set(perfil, { steamId, longo, expira });
      if (contas[perfil]) { delete contas[perfil]; await gravar().catch(() => {}); } // gravar já registrou a falha
    }
    let sobrou = tinha && !anterior; // havia conta que este Windows não abre: não dá para revogar daqui
    if (anterior && anterior !== longo) {
      try { await revogar(anterior); }
      catch (e) { sobrou = !RECUSA.has(e.eresult); log('[fork:steam-login] acesso anterior não revogado:', e.message); } // recusa definitiva: já não valia
    }
    return { steamId, sobrou };
  }

  const revogar = longo => chamar('RevokeToken', { token: longo, revoke_action: '1' });

  // Um QR: devolve o acesso longo, ou null quando ele venceu ou foi recusado (quem chama gera outro).
  async function umCodigo(f, limite) {
    const b = await chamar('BeginAuthSessionViaQR', { device_friendly_name: APARELHO, platform_type: TIPO_WEB, website_id: 'Store' });
    if (!b.client_id || !b.request_id || !/^https:\/\/s\.team\//.test(String(b.challenge_url))) throw falha('resposta', 'BeginAuthSessionViaQR', 'resposta incompleta');
    let id = String(b.client_id), falhas = 0;
    mostrar(f, { fase: 'escaneie', svg: qrSvg(String(b.challenge_url)) });
    const passo = Math.min(15, Math.max(1, Number(b.interval) || 5)) * 1000;
    while (!f.signal.aborted && agora() < limite) {
      await esperar(passo, f.signal);
      if (f.signal.aborted) return null;
      let r;
      try { r = await chamar('PollAuthSessionStatus', { client_id: id, request_id: String(b.request_id) }); falhas = 0; }
      catch (e) {
        if (e.codigo === 'recusado') return null;
        if (++falhas >= MAX_FALHAS) throw e;
        continue;
      }
      if (r.new_client_id) id = String(r.new_client_id);
      if (/^https:\/\/s\.team\//.test(String(r.new_challenge_url || ''))) mostrar(f, { fase: 'escaneie', svg: qrSvg(String(r.new_challenge_url)) });
      if (r.refresh_token) return { longo: String(r.refresh_token), curto: String(r.access_token || '') };
      if (r.had_remote_interaction && qr.fase === 'escaneie') { f.escaneou = true; mostrar(f, { fase: 'aprove', aviso: '' }); }
    }
    return null;
  }

  async function esperarQr(f) {
    const limite = agora() + PRAZO_MS;
    let r = null;
    for (let i = 0; i < MAX_CODIGOS && !r && !f.signal.aborted && agora() < limite; i++) {
      f.escaneou = false;
      r = await umCodigo(f, limite);
      if (!r && f.escaneou) mostrar(f, { aviso: 'nao-aprovado' });
    }
    if (f.signal.aborted) {
      // aprovado no mesmo instante em que a janela fechou: ninguém vai usar este acesso
      if (r) await revogar(r.longo).catch(e => log('[fork:steam-login] acesso cancelado não revogado:', e.message));
      return;
    }
    if (!r) { mostrar(f, { fase: 'vencido', svg: '' }); return; }
    mostrar(f, { fase: 'entrando', svg: '', aviso: '' });
    let steamId, sobrou;
    try { ({ steamId, sobrou } = await guardar(f.perfil, r.longo)); }
    catch (e) { await revogar(r.longo).catch(x => log('[fork:steam-login] acesso não gravado e não revogado:', x.message)); throw e; }
    const c = lerAcesso(r.curto);
    if (r.curto && c.steamId === steamId) curtos.set(f.perfil, { token: r.curto, expira: c.expira });
    log('[fork:steam-login] conta conectada no perfil', f.perfil);
    avisar(); // mesmo com a janela já fechada, as Configurações mostram a conta
    let jogos = null;
    try { jogos = await aoEntrar(f.perfil); } catch (e) { log('[fork:steam-login] lista de jogos depois do login:', e.message); }
    mostrar(f, { fase: 'ok', jogos, aviso: sobrou ? 'acesso-antigo' : '' });
  }

  async function start() {
    await carregar();
    const perfil = await perfilAtivo();
    if (!PERFIL_RE.test(String(perfil))) throw new Error('Perfil não encontrado.');
    cancel();
    const ctl = new AbortController();
    const f = { perfil, signal: ctl.signal, parar: () => ctl.abort(), fim: null };
    fluxo = f;
    qr = { fase: 'preparando', svg: '', aviso: '', jogos: null };
    avisar();
    f.fim = esperarQr(f).catch(e => {
      log('[fork:steam-login]', e.message);
      mostrar(f, { fase: 'erro', svg: '', motivo: e.codigo === 'rede' ? 'rede' : e.codigo === 'disco' ? 'disco' : 'steam' });
    });
    return getState();
  }

  // Fechar a janela, trocar de perfil ou sair do app encerra a espera.
  function cancel() {
    if (!fluxo) return;
    const f = fluxo;
    fluxo = null;
    qr = { fase: 'parado' };
    f.parar();
  }
  async function perfilMudou() {
    if (fluxo && fluxo.perfil !== await perfilAtivo()) cancel();
    avisar();
  }

  // Apaga daqui primeiro; a revogação na Steam depende de rede e o resultado volta para a tela orientar.
  async function logout() {
    await carregar();
    const perfil = await perfilAtivo();
    if (!contaDe(perfil)) return { ok: true, revogada: true, state: await getState() };
    cancel();
    const longo = longoDe(perfil);
    const antes = contas[perfil];
    delete contas[perfil];
    if (antes) {
      try { await gravar(); }
      catch (e) { contas[perfil] = antes; throw new Error('Não deu para apagar a conta deste PC. Tente de novo.'); }
    }
    memoria.delete(perfil);
    curtos.delete(perfil);
    // a lista sai antes da rede: fechar o app durante a espera deixaria os jogos da conta removida
    try { await aoSair(perfil); } catch (e) { log('[fork:steam-login] limpeza da lista:', e.message); }
    avisar();
    let revogada = false;
    if (longo) {
      try { await revogar(longo); revogada = true; }
      catch (e) { revogada = RECUSA.has(e.eresult); log('[fork:steam-login] revogação na Steam:', e.message); } // recusa definitiva: já não valia
    }
    return { ok: true, revogada, state: await getState() };
  }

  return { getState, conta, comAcesso, start, cancel, logout, perfilMudou, dispose: cancel, _fim: () => (fluxo ? fluxo.fim : Promise.resolve()) };
}

module.exports = { createSteamLogin, lerAcesso, limparContas };
