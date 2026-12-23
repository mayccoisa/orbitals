'use strict';
// [FORK] Janela "Entrar na Steam" por QR, nos dois modos (docs/STEAM-QR-PLAN.md, fatia 1). Carregada no primeiro uso por
// FORK_HUB.openSteamLogin. O processo principal conduz a espera e manda o estado; aqui só se desenha. O acesso da Steam
// nunca chega a esta tela. Não registra teclado nem lê o controle: a janela é do FORK_MODAL.
(function (root) {
  const t = (k, p) => { if (root.FORK_I18N) return root.FORK_I18N.t(k, p); if (k && typeof k === 'object') k = p && +p.n === 1 ? k.one : k.other; return String(k).replace(/\{(\w+)\}/g, (m, x) => (p && p[x] != null ? p[x] : m)); };
  const esc = s => root.FORK_ESC(s);
  const api = () => (root.boxshelf && root.boxshelf.fork) || null;

  const MOTIVOS = () => ({
    rede: t('A Steam não respondeu. Confira a internet e tente de novo.'),
    disco: t('Não deu para guardar a conta neste PC. Confira o espaço em disco e tente de novo.'),
    steam: t('A Steam recusou o pedido. Espere um pouco e tente de novo.')
  });
  const contaLabel = st => t('Conta terminada em {fim}', { fim: st.fimSteamId });

  // Estado do main -> o que a janela mostra. view: '' (segue o QR), 'conta' ou 'sair'. Sem DOM, para os testes.
  function modelo(st, view = '') {
    const q = (st && st.qr) || { fase: 'parado' };
    if (view === 'sair') return { titulo: t('Desconectar a Steam?'), texto: t('A lista de jogos desta conta sai deste perfil. Os instalados continuam.'), botoes: [['sim-sair', t('Desconectar'), ''], ['voltar', t('Cancelar'), 'primary']] };
    if (view === 'conta') return { titulo: t('Steam conectada'), texto: contaLabel(st), nota: st.temporaria ? t('Este Windows não consegue guardar a conta com segurança. Ela vale até você fechar o Orbitals.') : '', botoes: [['fechar', t('Concluir'), 'primary'], ['trocar', t('Entrar com outra conta'), ''], ['sair', t('Desconectar'), '']] };
    switch (q.fase) {
      case 'escaneie': return {
        titulo: t('Escaneie com o app da Steam'), qr: true,
        passos: [t('Abra o app da Steam no celular.'), t('Toque em Steam Guard e em Escanear um código QR.'), t('Aprove a entrada. A Steam pode mostrar só um acesso pelo navegador.')],
        nota: q.aviso === 'nao-aprovado' ? t('O pedido anterior não foi aprovado ou venceu. Este código é novo.') : '',
        botoes: [['fechar', t('Cancelar'), '']]
      };
      case 'aprove': return { titulo: t('Agora aprove no celular'), texto: t('O código foi lido. Falta confirmar a entrada no app da Steam.'), espera: true, botoes: [['fechar', t('Cancelar'), '']] };
      case 'entrando': return { titulo: t('Buscando seus jogos'), texto: t('A conta foi aprovada. Isso leva alguns segundos.'), espera: true, botoes: [['fechar', t('Fechar'), '']] };
      case 'ok': return {
        titulo: t('Steam conectada'),
        texto: q.jogos == null ? t('A lista de jogos ainda não chegou. O Orbitals tenta de novo na próxima atualização.') : t({ one: '1 jogo na sua conta.', other: '{n} jogos na sua conta.' }, { n: q.jogos }),
        nota: q.aviso === 'acesso-antigo' ? t('O acesso da conta anterior não foi removido da Steam. Remova no app dela, em Steam Guard.')
          : st.temporaria ? t('Este Windows não consegue guardar a conta com segurança. Ela vale até você fechar o Orbitals.') : t('Para ver os que não estão instalados, ligue "Mostrar não instalados" na Biblioteca.'),
        botoes: [['fechar', t('Concluir'), 'primary']]
      };
      case 'vencido': return { titulo: t('O código venceu'), texto: t('Ninguém escaneou a tempo.'), botoes: [['trocar', t('Gerar outro código'), 'primary'], ['fechar', t('Fechar'), '']] };
      case 'erro': return { titulo: t('Não deu para entrar'), texto: MOTIVOS()[q.motivo] || MOTIVOS().steam, botoes: [['trocar', t('Tentar de novo'), 'primary'], ['fechar', t('Fechar'), '']] };
      default: return { titulo: t('Gerando o código'), texto: '', espera: true, botoes: [['fechar', t('Cancelar'), '']] };
    }
  }

  function html(m, svg) {
    const passos = m.passos ? `<ol class="fksq-passos">${m.passos.map(p => `<li>${esc(p)}</li>`).join('')}</ol>` : '';
    return `<div class="fk-modal-body fksq-body${m.qr ? ' tem-qr' : ''}">
      ${m.qr ? `<div class="fksq-qr" role="img" aria-label="${esc(t('Código QR para entrar na Steam'))}">${svg}</div>` : ''}
      <div class="fksq-txt" role="status"><h2>${esc(m.titulo)}</h2>${m.texto ? `<p>${esc(m.texto)}</p>` : ''}${passos}
        ${m.espera ? '<div class="fksq-espera" aria-hidden="true"><i></i></div>' : ''}${m.nota ? `<p class="fksq-nota">${esc(m.nota)}</p>` : ''}
        <div class="fksq-acts">${m.botoes.map(([id, rotulo, cls]) => `<button type="button" class="fk-btn ${cls}" data-sq="${id}">${esc(rotulo)}</button>`).join('')}</div>
      </div></div>`;
  }

  let ui = null;
  // o mais antigo de dois estados não apaga o mais novo (a resposta do início pode chegar depois do aviso com o QR)
  const maisNovo = (atual, st) => !!st && !(atual && atual.seq > st.seq);
  function receber(st) { if (ui && maisNovo(ui.st, st)) { ui.st = st; desenhar(); } }
  function desenhar() {
    if (!ui || !ui.back.isConnected) return;
    const m = modelo(ui.st, ui.view);
    const svg = (ui.st && ui.st.qr && ui.st.qr.svg) || ''; // desenho feito pelo processo principal (companion.qrSvg)
    const novo = html(m, m.qr ? svg : '');
    if (novo === ui.html) return;
    const foco = ui.back.querySelector('.fk-pad-focus');
    const antes = foco && foco.dataset.sq;
    ui.html = novo;
    ui.box.innerHTML = novo;
    const alvo = (antes && ui.back.querySelector(`[data-sq="${antes}"]`)) || ui.back.querySelector('.primary') || ui.back.querySelector('[data-sq]');
    if (alvo) { alvo.classList.add('fk-pad-focus'); alvo.focus({ preventScroll: true }); }
  }

  async function comecar() {
    ui.view = '';
    ui.st = { ...ui.st, qr: { fase: 'preparando' } };
    desenhar();
    try { receber(await api().steamLoginStart()); }
    catch (e) { console.warn('[fork:steam-qr] início:', e && e.message); if (ui) { ui.st = { ...ui.st, qr: { fase: 'erro', motivo: 'disco' } }; desenhar(); } }
  }
  async function sair() {
    const b = root.BS_FORK_BRIDGE;
    let texto;
    try {
      const r = await api().steamLoginLogout();
      texto = r.revogada ? t('Steam desconectada.') : t('Steam desconectada deste PC. Sem resposta da Steam: remova o acesso também no app dela, em Steam Guard.');
    } catch (e) { texto = (e && e.message) || t('Não deu para desconectar. Tente de novo.'); }
    if (b && b.toast) b.toast(texto);
    if (ui) ui.back._fkClose();
  }
  function onClick(e) {
    const b = e.target.closest('[data-sq]');
    if (!b || !ui || ui.saindo) return;
    const k = b.dataset.sq;
    if (k === 'fechar') ui.back._fkClose();
    else if (k === 'trocar') comecar();
    else if (k === 'sair') { ui.view = 'sair'; desenhar(); }
    else if (k === 'voltar') { ui.view = 'conta'; desenhar(); }
    else if (k === 'sim-sair') { ui.saindo = true; sair(); }
  }

  // onDone roda ao fechar, para a tela de baixo reler a conta.
  async function open({ onDone = null } = {}) {
    const f = api();
    if (!f || !f.steamLoginStart || !root.FORK_MODAL || (ui && ui.back.isConnected)) return;
    const tv = root.document.body.classList.contains('fkc-console-theme'), opener = root.document.activeElement;
    const eu = ui = { st: null, view: '', html: '', saindo: false, back: null, box: null, off: null };
    ui.back = root.FORK_MODAL.open({
      id: 'fkSteamQr', ariaLabel: t('Entrar na Steam'), html: `<div class="fk-modal fksq${tv ? ' is-console' : ''}"></div>`,
      onAction: act => { if (act === 'back' && ui && ui.view === 'sair' && !ui.saindo) { ui.view = 'conta'; desenhar(); return true; } return false; },
      onClose: () => {
        if (eu.off) eu.off();
        ui = null;
        f.steamLoginCancel().catch(e => console.warn('[fork:steam-qr] cancelar:', e && e.message));
        if (opener && opener.isConnected && opener.focus) opener.focus({ preventScroll: true });
        if (onDone) onDone();
      }
    });
    ui.box = ui.back.querySelector('.fksq');
    ui.box.addEventListener('click', onClick);
    ui.off = f.onSteamLoginChanged(st => { if (ui === eu) receber(st); });
    desenhar();
    const st = await f.steamLoginState().catch(e => { console.warn('[fork:steam-qr] estado:', e && e.message); return null; });
    if (ui !== eu) return;
    if (maisNovo(ui.st, st)) ui.st = st;
    if (st && st.conectada && !st.expirada) { ui.view = 'conta'; desenhar(); } else comecar();
  }

  // A linha das Configurações, igual nos dois modos.
  function linha(st) {
    if (!st || !st.conectada) return { sub: t('Escaneie um QR com o celular para ver os jogos da sua conta'), btn: t('Entrar') };
    if (st.expirada) return { sub: t('O acesso venceu. A última lista de jogos continua na Biblioteca.'), btn: t('Entrar de novo') };
    return { sub: contaLabel(st), btn: t('Ver conta') };
  }

  const mod = { open, modelo, linha, maisNovo };
  if (typeof module !== 'undefined' && module.exports) module.exports = mod;
  else root.FORK_STEAM_QR = mod;
})(typeof window !== 'undefined' ? window : globalThis);
