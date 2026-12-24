'use strict';
// [FORK] STEAM-CONTAS-NUVEM-PLAN, fatia 1: o SteamID e a chave da Web API da Steam acompanham a conta do Orbitals.
// Vale a última salva (D3). A chave só sobe com o sim da pessoa (D2); receber não pede nada.
//   <userData>/steam-conta.json, que nunca leva a chave:
//     conta: vínculo a que o resto pertence · id: SteamID que a conta tinha na última conversa · idDigitado: já era o daqui
//     chaveEm: versão da chave da nuvem já conhecida · daConta: a chave deste aparelho veio da nuvem
//     digitadaEm: quando a chave foi digitada aqui · removida: a pessoa tirou a chave daqui, não trazer de volta
//     envia: true, false ou ausente (ainda não respondeu) · recusada: a Steam não aceitou a chave digitada
//     quis: disse "sim" e a chave foi recusada; a próxima que salvar sobe
//     convidada: o aviso que leva à pergunta da D2 já saiu · avisar: chegou algo e o resto do app ainda não soube · pendente: { steamId, base, chave, apagar: { em } }
// Uma conversa com o servidor por vez, na fila. O que a pessoa salva não espera a fila: quem está nela confere, logo antes
// de gravar, se o aparelho ou o vínculo mudou no meio, e desiste.
// Nenhum log daqui leva a chave: só a rota e o código da resposta.
const path = require('path');
const fsx = require('./util/fsx');

const ROTA = '/api/device/steam/conta';
const ID_RE = /^\d{17}$/;
const CHAVE_RE = /^[0-9a-f]{32}$/i;
const RECUSAS = [400, 409, 422]; // tentar de novo daria no mesmo

/**
 * request(rota, opts) -> { status, body: Buffer } · conta() -> marca do vínculo, '' sem conta
 * steam: { getCredentials, setConfig, esquecerLista } · steamIdAntigo(): o SteamID pela rota de antes, se faltar a nova
 * aoReceber({ chave }) roda fora da fila, com tudo já gravado no aparelho; se falhar, roda de novo na próxima busca
 */
function createSteamContaNuvem({ dataDir, request, conta, steam, steamIdAntigo = async () => '', aoReceber = async () => {}, onChanged = () => {}, log = () => {} }) {
  const arquivo = path.join(dataDir, 'steam-conta.json');
  let st = { pendente: {} };
  let lido = null, avisando = null;
  let escritas = 0; // sobe a cada gravação no aparelho
  let fila = Promise.resolve(), disco = Promise.resolve();
  const emFila = fn => { const p = fila.then(fn); fila = p.catch(() => {}); return p; };

  const carregar = () => (lido = lido || fsx.readJson(arquivo, null).then(raw => {
    st = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    if (!st.pendente || typeof st.pendente !== 'object') st.pendente = {};
  }));
  const gravar = (oQue = null) => (disco = disco.then(async () => {
    try { await fsx.writeJsonAtomic(arquivo, oQue || st); }
    catch (e) { log('[fork:steam-conta] steam-conta.json não gravado:', e.message); }
  }));
  const avisarTela = async () => { try { onChanged(await estado()); } catch (e) { log('[fork:steam-conta] aviso falhou:', e.message); } };
  const noAparelho = patch => { escritas++; return steam.setConfig(patch); };
  // fn recebe as credenciais e a versão delas, e roda no mesmo instante em que se confere que ninguém gravou no meio
  async function comCredenciais(fn) {
    for (;;) {
      const v = escritas, c = (await steam.getCredentials()) || {};
      if (v === escritas) return fn(c, v);
    }
  }

  // status 0: sem internet, ou o vínculo mudou. O pedido sai com a chave do vínculo do instante, por isso a conferência aqui.
  async function pedir(marca, method, rota = ROTA, corpo = null) {
    if (conta() !== marca || st.conta !== marca) return { status: 0, dados: {} };
    try {
      const r = await request(rota, {
        method, timeoutMs: 20000, maxBytes: 16384,
        ...(corpo ? { body: Buffer.from(JSON.stringify(corpo), 'utf8'), contentType: 'application/json; charset=utf-8' } : {})
      });
      if (conta() !== marca || st.conta !== marca) return { status: 0, dados: {} };
      if (r.status !== 200) log('[fork:steam-conta]', method, rota, 'respondeu', r.status);
      let dados = {};
      try { dados = JSON.parse(r.body.toString('utf8')) || {}; } catch { /* 404 do servidor antigo vem em texto */ }
      return { status: r.status, dados };
    } catch (e) {
      log('[fork:steam-conta]', method, rota, 'sem resposta:', e.code || e.name || 'erro');
      return { status: e.code === 'servidor-proprio' ? 404 : 0, dados: {} };
    }
  }

  const ligadoNaConta = () => st.envia === true || (st.envia !== false && !!(st.daConta || st.chaveEm));
  async function estado() {
    await carregar();
    const ligada = !!conta();
    return comCredenciais(c => ({
      ligada,
      temChave: !!c.apiKey,
      daConta: ligada && !!st.daConta,
      envia: ligada && ligadoNaConta(),
      perguntar: ligada && !!c.apiKey && typeof st.envia !== 'boolean' && !ligadoNaConta(),
      recusada: !!st.recusada,
      pendente: Object.keys(st.pendente).length > 0,
      apagando: !!st.pendente.apagar
    }));
  }
  // O aviso que leva à pergunta sai uma vez por conta. true: é agora.
  async function convidar() {
    const { perguntar } = await estado(); // lê o disco antes de olhar st
    if (!perguntar || st.convidada) return false;
    st.convidada = true;
    await gravar();
    return true;
  }

  // D6: o que veio da nuvem sai, com a lista de jogos que ela trouxe; o digitado fica
  async function limpar() {
    if (!st.conta && !st.id) return;
    let tirouChave = false;
    await comCredenciais(c => {
      const patch = {};
      if (st.daConta) { patch.apiKey = ''; tirouChave = true; }
      if (st.id && c.steamIdSalvo === st.id && !st.idDigitado) patch.steamId = '';
      st = { pendente: {} };
      return Object.keys(patch).length ? noAparelho(patch) : null;
    });
    if (tirouChave) await steam.esquecerLista();
    await gravar();
  }

  async function enviarSteamId(marca, valor, base) {
    const r = await pedir(marca, 'PUT', ROTA, { steamId: valor, ...(base === undefined ? {} : { base }) });
    if (r.status === 200) st.id = valor;
    if ((r.status === 200 || RECUSAS.includes(r.status)) && st.pendente.steamId === valor) { delete st.pendente.steamId; delete st.pendente.base; }
    return r;
  }
  const enviarChave = marca => comCredenciais(async (c, v) => {
    if (conta() !== marca || st.conta !== marca) return 0;
    if (st.envia !== true || st.daConta || !c.apiKey) { delete st.pendente.chave; return 0; }
    const r = CHAVE_RE.test(c.apiKey) ? await pedir(marca, 'PUT', ROTA, { chave: c.apiKey }) : { status: 422, dados: {} };
    if (r.status === 200) st.chaveEm = String(r.dados.chaveEm || '').slice(0, 40);
    if (escritas === v && (r.status === 200 || RECUSAS.includes(r.status))) { // outra chave salva no meio ainda precisa subir
      delete st.pendente.chave;
      if (r.status === 200) delete st.recusada; else st.recusada = true;
    }
    return r.status;
  });
  async function apagarDaNuvem(marca) {
    const { status } = await pedir(marca, 'DELETE', ROTA + '/chave');
    if (status === 200) { delete st.pendente.apagar; delete st.chaveEm; }
    return status;
  }

  // O SteamID pendente só vale se a conta não mudou desde então (P2). Conta vazia recebe o deste aparelho.
  async function acertarSteamId(marca, nuvem) {
    const p = st.pendente;
    let valor = '';
    if (p.steamId) {
      if (p.steamId !== nuvem.id && (!nuvem.id || nuvem.id === (st.id || ''))) valor = p.steamId;
      else { delete p.steamId; delete p.base; }
    } else if (!nuvem.id && !st.id) {
      // o detectado na Steam só sobe com o sim: ninguém digitou esse número
      await comCredenciais(c => { valor = c.steamIdSalvo || (st.envia === true ? c.steamId : ''); if (c.steamIdSalvo) st.idDigitado = true; });
    }
    if (!ID_RE.test(valor)) return;
    const r = await enviarSteamId(marca, valor, st.id || '');
    if (r.status === 200) nuvem.id = valor;
    else if (r.status === 409 && ID_RE.test(r.dados.steamId)) nuvem.id = r.dados.steamId;
  }

  // Resolve o que ficou para subir ou apagar. Deixa nuvem.chave vazia quando não há nada a receber nesta busca.
  async function acertarChave(marca, nuvem) {
    const p = st.pendente, { chave, em } = nuvem;
    if (p.apagar) {
      const nossa = chave && (em === p.apagar.em || await comCredenciais(c => c.apiKey === chave));
      if (nossa) { await apagarDaNuvem(marca); nuvem.chave = ''; } else delete p.apagar; // já saiu, ou é uma mais nova de outro aparelho
      return;
    }
    if (!chave && st.chaveEm) { // desligaram em outro aparelho: vale para a conta, e nenhum aparelho manda de volta
      delete st.chaveEm; delete p.chave; st.envia = false;
      return;
    }
    if (!p.chave) return;
    const mesma = chave && await comCredenciais(c => c.apiKey === chave);
    if (mesma || (chave && em !== (st.chaveEm || '') && !(Date.parse(st.digitadaEm) > Date.parse(em)))) { delete p.chave; return; }
    const status = await enviarChave(marca);
    if (RECUSAS.includes(status)) st.chaveEm = em; // recusada, fica só aqui: a da nuvem não passa por cima dela
    nuvem.chave = '';
  }

  // Devolve [estado novo, o que gravar no aparelho]
  function decidir(c, nuvem) {
    const novo = { ...st, pendente: { ...st.pendente } }, patch = {};
    if (nuvem.id && !novo.pendente.steamId) {
      if (c.steamIdSalvo !== nuvem.id) { patch.steamId = nuvem.id; delete novo.idDigitado; }
      else if (!novo.id) novo.idDigitado = true; // já era o deste aparelho: sair da conta não tira
      novo.id = nuvem.id;
    }
    if (nuvem.chave && c.apiKey === nuvem.chave) novo.chaveEm = nuvem.em;
    else if (nuvem.chave) {
      // digitada aqui e ainda sem resposta: quem decide é a pessoa, não a nuvem
      const troca = novo.daConta || (novo.envia === true && nuvem.em !== (novo.chaveEm || ''));
      if (c.apiKey ? troca : !novo.removida) {
        patch.apiKey = nuvem.chave; patch.daConta = true;
        novo.daConta = true; novo.chaveEm = nuvem.em;
        delete novo.digitadaEm; delete novo.recusada;
        if (novo.envia === false) delete novo.envia;
      }
    }
    if (Object.keys(patch).length) novo.avisar = { chave: 'apiKey' in patch || !!(st.avisar && st.avisar.chave) };
    return [novo, patch];
  }

  async function buscarNaFila() {
    const marca = conta(), falhou = (status = 0) => ({ ok: false, status, steamId: '' });
    await carregar();
    if (!marca) return falhou();
    if (st.conta && st.conta !== marca) await limpar(); // outro vínculo: nada da conta anterior fica
    st.conta = marca;
    const inicio = escritas, mudou = () => conta() !== marca || st.conta !== marca;
    const r = await pedir(marca, 'GET');
    let temChaves = true;
    if (r.status === 404) {
      temChaves = false;
      try { r.dados = { steamId: await steamIdAntigo() }; r.status = 200; }
      catch (e) { log('[fork:steam-conta] rota antiga sem resposta:', e.statusCode || e.code || 'erro'); }
    }
    if (r.status !== 200 || mudou()) return falhou(r.status);
    if (escritas !== inicio) return { ...falhou(), interrompida: true };
    const d = r.dados, nuvem = { id: ID_RE.test(d.steamId) ? d.steamId : '', chave: CHAVE_RE.test(d.chave) ? d.chave : '', em: String(d.chaveEm || '').slice(0, 40) };
    await acertarSteamId(marca, nuvem);
    if (temChaves && !mudou() && escritas === inicio) await acertarChave(marca, nuvem);
    if (mudou()) return falhou();

    const [base, novo, patch] = await comCredenciais(c => [st, ...decidir(c, nuvem)]);
    await gravar(novo); // antes da chave: se o app cair no meio, já se sabe que ela é da conta
    if (mudou() || st !== base || escritas !== inicio) { await gravar(); return { ...falhou(), interrompida: !mudou() }; }
    st = novo;
    if (Object.keys(patch).length) await noAparelho(patch);
    return { ok: true, status: 200, steamId: st.id || '', chegou: 'apiKey' in patch };
  }

  // O resto do app fica sabendo fora da fila: buscar a lista de jogos na Steam pode demorar
  function avisar() {
    const a = st.avisar;
    if (!a || avisando) return avisando;
    avisando = Promise.resolve().then(() => aoReceber({ chave: !!a.chave }))
      .then(() => { if (st.avisar === a) { delete st.avisar; return gravar(); } })
      .catch(e => log('[fork:steam-conta] depois de receber:', e.name || 'erro'))
      .finally(() => { avisando = null; });
    return avisando;
  }

  // Chamada no login e na abertura. Devolve { ok, status, steamId, chegou }.
  async function buscar() {
    let r;
    for (let i = 0; i < 3; i++) { // a pessoa salvou no meio: o que ela salvou já está na fila, na frente desta
      r = await emFila(buscarNaFila);
      if (!r.interrompida) break;
    }
    await avisar();
    await avisarTela();
    return r;
  }

  // A pessoa salvou nas Configurações: o aparelho grava na hora e a conta recebe depois. Devolve a configuração salva.
  async function salvar(patch = {}) {
    await carregar();
    const marca = conta();
    if (marca && st.conta && st.conta !== marca) await limpar();
    return comCredenciais(antes => {
      if (marca) st.conta = marca;
      const p = st.pendente;
      const id = 'steamId' in patch ? String(patch.steamId || '').replace(/\D+/g, '') : antes.steamIdSalvo || '';
      const chave = 'apiKey' in patch ? String(patch.apiKey || '').trim() : antes.apiKey;
      if (chave !== antes.apiKey) {
        for (const k of ['daConta', 'removida', 'digitadaEm', 'recusada']) delete st[k];
        if (st.envia !== true) delete st.chaveEm; // é outra chave: a pessoa ainda não disse se esta sobe
        delete p.chave;
        if (chave && marca && st.quis) { st.envia = true; delete p.apagar; delete st.chaveEm; } // o "sim" era para a chave certa
        delete st.quis;
        if (!chave) st.removida = true;
        else { st.digitadaEm = new Date().toISOString(); if (marca && st.envia === true) p.chave = true; }
      }
      if (id !== (antes.steamIdSalvo || '')) {
        st.idDigitado = true;
        delete p.steamId; delete p.base;
        if (marca && ID_RE.test(id) && id !== st.id) {
          p.steamId = id;
          if (id === antes.steamId) p.base = st.id || ''; // só confirmou o que a Steam daqui detectou: não passa por cima da conta
        }
      }
      gravar();
      // entra na fila já, na frente de uma busca que recomece por causa desta gravação
      if (marca) emFila(() => subirSalvo(marca)).then(avisar).then(avisarTela).catch(e => log('[fork:steam-conta] depois de salvar:', e.message));
      return noAparelho(patch);
    });
  }
  async function subirSalvo(marca) {
    const p = st.pendente;
    if (st.conta !== marca) return;
    let conferir = false;
    if (p.steamId) conferir = (await enviarSteamId(marca, p.steamId, p.base)).status === 409;
    if (st.pendente.chave) await enviarChave(marca);
    await gravar();
    if (conferir || !st.id) await buscarNaFila();
  }

  // D2 e D9: a resposta da pergunta única e o interruptor. Desligar apaga da nuvem; os outros aparelhos ficam com a deles.
  async function definirEnvio(liga) {
    await carregar();
    const marca = conta();
    if (!marca) return { ok: false, code: 'sem-conta' };
    if (st.conta && st.conta !== marca) await limpar();
    st.conta = marca;
    if (liga === true) {
      const apagar = st.pendente.apagar;
      await comCredenciais(c => {
        st.envia = true;
        escritas++; // uma busca no meio recomeça, senão gravaria a resposta antiga por cima
        for (const k of ['removida', 'recusada', 'chaveEm', 'quis']) delete st[k];
        delete st.pendente.apagar;
        if (c.apiKey && !st.daConta) st.pendente.chave = true;
      });
      await gravar();
      await buscar();
      if (st.recusada) { // nada subiu: volta a não enviar, e o que faltava apagar continua faltando
        st.envia = false;
        st.quis = true;
        if (apagar) st.pendente.apagar = apagar;
        await gravar();
        return { ok: false, code: 'recusada' };
      }
    } else {
      const tem = ligadoNaConta() || st.pendente.chave || st.pendente.apagar; // o primeiro "Não" não apaga a de outro aparelho
      st.envia = false;
      escritas++;
      delete st.quis;
      delete st.pendente.chave;
      if (tem) st.pendente.apagar = st.pendente.apagar || { em: st.chaveEm || '' };
      await gravar();
      if (tem) await emFila(() => apagarDaNuvem(marca));
      await gravar();
    }
    await avisarTela();
    const falta = st.pendente.chave || st.pendente.apagar;
    return { ok: !falta, code: falta ? 'pendente' : '' };
  }

  // Última chance de cumprir um "apagar" que ficou sem internet: depois de trocar o vínculo não há mais como. false: não deu.
  async function antesDeSair() {
    await carregar();
    const marca = conta();
    if (!st.pendente.apagar || !marca || st.conta !== marca) return true;
    return (await emFila(() => apagarDaNuvem(marca))) === 200;
  }
  const sair = async () => { await carregar(); await limpar(); };
  return { buscar, salvar, definirEnvio, convidar, antesDeSair, sair, estado, parada: () => fila.then(() => disco) };
}

module.exports = { createSteamContaNuvem, ROTA };
