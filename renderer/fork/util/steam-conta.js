'use strict';
// [FORK] A Steam na conta do Orbitals, na tela (STEAM-CONTAS-NUVEM-PLAN D2, D8, D9): a pergunta única, o interruptor, o que
// falta para listar os não instalados e o aviso de Steam ausente. Configurações, Downloads, Biblioteca e onboarding, nos dois
// modos, usam os textos e as ações daqui. Só chega à tela o que main/fork/steam-conta-nuvem.js devolve em estado(), sem chave.
// Quem carrega é o manager: FORK_HUB.steamConta().then(m => ...).
(function (root) {
  const t = (k, p) => (root.FORK_I18N ? root.FORK_I18N.t(k, p) : String(k).replace(/\{(\w+)\}/g, (m, x) => (p && p[x] != null ? p[x] : m)));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const api = () => (root.boxshelf && root.boxshelf.fork) || null;
  const recusou = () => t('A Steam não aceitou a chave. Confira e salve de novo.');
  let ultimo = null, mexendo = false, ouvindo = false;

  // st: resposta de steamContaState(). → { on, warn, title, sub }
  function view(st = ultimo) {
    const s = st || {}, out = (sub, warn = false) => ({ on: !!s.envia, warn, title: t('Usar em todos os meus aparelhos'), sub: (warn ? '▲ ' : '') + sub });
    if (!st) return out(t('Estado da sua conta ainda não lido'));
    if (!s.ligada) return out(t('Primeiro entre na sua conta do Orbitals'));
    if (s.recusada) return out(t('A Steam não aceitou a chave. Ela ficou só neste aparelho.'), true);
    if (s.apagando) return out(t('Falta apagar a chave da sua conta. O Orbitals tenta de novo sozinho.'), true);
    if (s.envia && s.pendente) return out(t('Falta enviar. O Orbitals tenta de novo sozinho.'), true);
    if (s.daConta) return out(t('A chave veio da sua conta do Orbitals'));
    if (s.envia) return out(s.temChave ? t('A chave vai cifrada para a sua conta do Orbitals') : t('Ligado, mas falta salvar a chave'));
    return out(s.temChave ? t('A chave fica só neste aparelho') : t('Traz a chave, se outro aparelho já enviou'));
  }

  // Atualiza a linha já desenhada, sem redesenhar a tela: quem está digitando a chave não perde o texto
  function pintar() {
    if (!root.document) return;
    const v = view(), por = (el, s) => { if (el) el.textContent = s; };
    for (const el of root.document.querySelectorAll('[data-cfg="steam.conta"]')) {
      el.setAttribute('aria-checked', String(v.on));
      const linha = el.closest('.fkcs-row, .fkds-row, .fkdl-cfg-row');
      por(linha && linha.querySelector('.fkcs-row-sub, .fkds-row-sub, .fkdl-cfg-sub'), v.sub);
      if (el.matches('.fkcs-row')) { por(el.querySelector('.fkcs-state'), v.on ? t('Ligado') : t('Desligado')); const b = el.querySelector('.fkcs-switch'); if (b) b.classList.toggle('is-on', v.on); }
      if (el.matches('.fkc-btn')) por(el, v.on ? t('Ligado') : t('Desligado'));
    }
  }
  function receber(st) {
    const antes = ultimo;
    ultimo = st || null;
    pintar();
    // a resposta da Steam chega depois de salvar, com a pessoa já em outro lugar
    if (st && st.recusada && !(antes && antes.recusada) && antes && !mexendo && root.FORK_BG_ACTIVITY) root.FORK_BG_ACTIVITY.toast(t('Chave da Steam recusada'), recusou(), { kind: 'err', dedupeKey: 'steam:conta:recusada' });
  }

  async function estado() {
    const f = api();
    if (!f || !f.steamContaState) return null;
    if (!ouvindo && f.onSteamContaChanged) { ouvindo = true; f.onSteamContaChanged(receber); }
    try { receber(await f.steamContaState()); } catch (e) { console.warn('[fork:steam-conta] estado não lido:', e.message); }
    return ultimo;
  }

  async function definir(liga) {
    mexendo = true;
    try {
      const r = (await api().steamContaDefinirEnvio(liga)) || {};
      await estado();
      if (r.code === 'sem-conta') return t('Primeiro entre na sua conta do Orbitals.');
      if (r.code === 'recusada') return recusou();
      if (r.code === 'pendente') return liga ? t('Sem resposta da nuvem. O Orbitals envia assim que der.') : t('Sem resposta da nuvem. O Orbitals apaga assim que der.');
      return liga ? t('Pronto. Seus outros aparelhos recebem ao abrir o Orbitals.') : t('A chave fica só neste aparelho.');
    } finally { mexendo = false; }
  }

  // O interruptor. Ligar já é o "sim"; desligar conta o que acontece com os outros aparelhos (D9). '' = nada mudou.
  async function alternar() {
    const st = await estado();
    if (!st) return '';
    if (!st.ligada) return t('Primeiro entre na sua conta do Orbitals.');
    if (!st.envia) return definir(true);
    const sim = root.FORK_CONFIRM && await root.FORK_CONFIRM.ask({
      title: t('Parar de usar em todos os aparelhos?'), action: t('Desligar'), danger: false,
      text: t('A chave sai da sua conta do Orbitals. Um aparelho novo não recebe mais.'),
      note: t('Os aparelhos que já receberam continuam com ela.')
    });
    return sim ? definir(false) : '';
  }

  // A pergunta única (D2). Fechar sem escolher não é resposta: nada sobe e a pergunta pode voltar.
  let aberta = null; // salvar duas vezes seguidas não empilha duas perguntas
  const perguntar = () => aberta || (aberta = pergunta().finally(() => { aberta = null; }));
  // Antes de perguntar, a Steam confere a chave salva e a lista já vem. Devolve o erro, ou '' (sem chave não há o que conferir).
  async function conferir() {
    const f = api();
    if (!f || !f.steamDownloadsRefreshOwned) return '';
    const r = await f.steamDownloadsRefreshOwned({ force: true }).catch(e => ({ error: e && e.message }));
    return r && r.error && r.reason !== 'missing_api_key' ? t('Não conectou: {erro}', { erro: r.error }) : '';
  }
  async function pergunta() {
    const st = await estado();
    if (!st || !st.perguntar || !root.FORK_CONFIRM) return '';
    const r = await root.FORK_CONFIRM.pick({
      title: t('Usar sua Steam em todos os seus aparelhos?'),
      text: t('A chave da Web API vai cifrada para a sua conta do Orbitals, e o SteamID, se ainda não estiver lá. Entrando nela em outro aparelho, os jogos não instalados aparecem sem digitar nada.'),
      options: [
        { id: 'sim', label: t('Usar em todos'), sub: t('Dá para desligar em Configurações, Conquistas') },
        { id: 'nao', label: t('Só neste aparelho'), sub: t('A chave não sai daqui') }
      ]
    });
    return r ? definir(r === 'sim') : '';
  }

  // O aviso da central leva aqui. Já respondida, abre onde o interruptor fica.
  async function abrir() {
    const st = await estado();
    if (!st || !st.perguntar) { configurar(); return; }
    const msg = await perguntar(), b = root.BS_FORK_BRIDGE;
    if (msg && b && b.toast) b.toast(msg);
  }
  const configurar = () => { if (root.FORK_STEAM_DOWNLOADS) root.FORK_STEAM_DOWNLOADS.openPage({ tab: 'config' }); };

  // D8: sem o programa da Steam, instalar não faz nada. Devolve a mensagem para a tela.
  async function semSteam() {
    const sim = root.FORK_CONFIRM && await root.FORK_CONFIRM.ask({
      title: t('A Steam não está neste PC'), action: t('Baixar a Steam'), danger: false,
      text: t('Quem baixa e instala o jogo é o programa da Steam. Instale, entre na sua conta e tente de novo.'),
      note: t('O botão abre a página oficial da Steam no navegador.')
    });
    if (!sim) return t('Este jogo precisa da Steam instalada.');
    await api().steamDownloadsAction({ action: 'getSteam' });
    return t('Página da Steam aberta no navegador.');
  }

  // ---------- o que falta para listar os não instalados ----------
  // '' quando não falta nada ou o estado da Steam ainda não chegou
  function falta(cfg = root.FORK_STEAM_DOWNLOADS && root.FORK_STEAM_DOWNLOADS.getState().config) {
    if (!cfg || cfg.carregando || (cfg.hasApiKey && cfg.steamId)) return '';
    const s = ultimo || {};
    if (cfg.hasApiKey) return t('Falta o SteamID64 da sua conta Steam.');
    if (!s.ligada) return t('Falta a chave da Web API da Steam. Salve aqui ou entre na conta do Orbitals que já tem uma.');
    return t('Falta a chave da Web API da Steam. Salve aqui, ou envie de um aparelho que já tem.');
  }
  const botaoFalta = hints => (falta() ? `<button type="button" class="fkc-btn" data-steam-act="conta" data-fx data-fx-group="content" data-fx-id="steam-conta" title="${esc(falta())}" data-fx-hints="ok:${esc(t('Configurar'))};${esc(hints)}">${esc(t('Ver não instalados'))}</button>` : '');

  const out = { view, estado, alternar, conferir, perguntar, abrir, configurar, semSteam, falta, botaoFalta };
  if (typeof module !== 'undefined' && module.exports) module.exports = out;
  root.FORK_STEAM_CONTA = out;
})(typeof window !== 'undefined' ? window : globalThis);
