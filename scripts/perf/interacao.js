// Roteiro de interação avaliado na janela do Orbitals pelo medir.mjs (via CDP, Runtime.evaluate).
// A biblioteca de 3000 jogos é sintética e só existe em memória: troca o BS_FORK_BRIDGE.getShelves
// enquanto mede e devolve o original no fim. Layout e tema também voltam ao valor de antes.
(async () => {
  const W = ms => new Promise(r => setTimeout(r, ms));
  const quadro = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const tecla = (k, alvo) => {
    const o = { key: k, code: k, bubbles: true, cancelable: true };
    const el = alvo || document.activeElement || document.body;
    el.dispatchEvent(new KeyboardEvent('keydown', o));
    el.dispatchEvent(new KeyboardEvent('keyup', o));
  };
  const esperar = async (cond, ms) => { const fim = performance.now() + ms; while (performance.now() < fim) { if (cond()) return true; await W(10); } return false; };
  const est = t => { t = t.slice().sort((a, b) => a - b); return { med: +t[Math.floor(t.length / 2)].toFixed(2), p95: +t[Math.min(t.length - 1, Math.floor(t.length * 0.95))].toFixed(2) }; };
  const out = { avisos: [] };
  const hub = window.FORK_HUB;
  if (!hub || !window.BS_FORK_BRIDGE) return { erro: 'FORK_HUB ou BS_FORK_BRIDGE ausente na janela' };

  // O tema pedido na config (a semente dev-seed grava forkTheme 'console') carrega sob demanda:
  // FORK_HUB.init chama setTheme('console') e o activeTheme só vira 'console' quando o script chega.
  // Ler getTheme() nesse meio devolve 'padrao', o setTheme('padrao') vira nada e a casca do Console
  // monta por cima do platform-hub logo depois (0 cards). Por isso o roteiro espera o tema pedido assentar.
  const cfg = (BS_FORK_BRIDGE.getConfig && BS_FORK_BRIDGE.getConfig()) || {};
  const temaPedido = (cfg.ui && cfg.ui.forkTheme) || 'padrao';
  if (temaPedido === 'console' && hub.setTheme) { try { await hub.setTheme('console', false); } catch (e) { out.avisos.push('tema Console pedido na config não carregou: ' + e.message); } await W(600); }
  const layoutOrig = hub.getLayout && hub.getLayout();
  const temaOrig = hub.getTheme && hub.getTheme();
  out.tema_na_abertura = { pedido: temaPedido, ativo: temaOrig };
  const shelvesOrig = BS_FORK_BRIDGE.getShelves;
  const fontes = ['steam', 'epic', 'gog'];
  const mk = (sys, n, pre) => Array.from({ length: n }, (_, i) => ({ id: sys + '-' + i, title: (i % 50 === 0 ? 'Pokémon Edição ' + i : pre + ' ' + i), source: fontes[i % 3] }));
  const falsa = [{ id: 'pc', name: 'PC', games: mk('pc', 1500, 'Jogo PC') }, { id: 'ps2', name: 'PlayStation 2', games: mk('ps2', 800, 'Jogo PS2') }, { id: 'snes', name: 'SNES', games: mk('snes', 700, 'Jogo SNES') }];

  try {
    BS_FORK_BRIDGE.getShelves = () => falsa;
    // 1.15: o layout platform-hub saiu (docs/MODO-DESKTOP-PLAN.md); grade, D-pad e busca agora são medidos no tema
    // em uso, o Console: Biblioteca › Todos os jogos com 3000 jogos, e a Busca do Console.
    if (hub.getTheme() !== 'console') await hub.setTheme('console', false);
    const montou0 = await esperar(() => window.FORK_CONSOLE && FORK_CONSOLE.isMounted && FORK_CONSOLE.isMounted(), 8000);
    const quadroDoHub = () => ({ tema: hub.getTheme(), consoleMontado: !!(window.FORK_CONSOLE && FORK_CONSOLE.isMounted && FORK_CONSOLE.isMounted()), secao: window.FORK_CONSOLE && FORK_CONSOLE.getSection && FORK_CONSOLE.getSection(), tiles: document.querySelectorAll('.fkl-tile').length, modal: (window.FORK_MODAL && FORK_MODAL.top() && `${FORK_MODAL.top().className} | ${FORK_MODAL.top().getAttribute('aria-label') || ''} | ${(FORK_MODAL.top().innerText || '').slice(0, 80)}`) || null, inertes: document.querySelectorAll('[inert]').length });
    if (!montou0) { out.erro = 'tema Console não montou em 8 s'; out.estado = quadroDoHub(); return out; }
    // Com duas contas nos dados de teste (desde 05/12/2026) o boot abre "Quem vai jogar?", que deixa o resto da tela
    // inert: o clique na aba Todos não chegava e a grade ficava sem medida. Escolhe a conta atual, como a pessoa faz.
    // Ele abre em momentos diferentes conforme o boot, então é conferido logo antes de cada medida que clica.
    // A tela "Novidades da versão" (dados isolados nunca viram a versão atual) faz o mesmo. Fecha o que a abertura empilhou,
    // escolhendo a conta atual no "Quem vai jogar?" (ele abre depois que a outra modal fecha).
    const fecharQuemJoga = async () => {
      for (let i = 0; i < 4 && window.FORK_MODAL && FORK_MODAL.top(); i++) {
        const quemJoga = document.querySelector('.fk-acc-backdrop');
        const atual = quemJoga && (quemJoga.querySelector('.fk-acc-card[data-fx-default]') || quemJoga.querySelector('[data-acc]'));
        if (atual) atual.click(); else FORK_MODAL.closeAll();
        await esperar(() => !FORK_MODAL.top(), 3000);
        await W(700);
      }
      if (window.FORK_MODAL && FORK_MODAL.top()) out.avisos.push('uma modal da abertura não fechou; a grade pode ficar sem medida');
    };
    await W(800);
    if (FORK_CONSOLE.refreshLibrary) FORK_CONSOLE.refreshLibrary();
    await W(600);

    // 1. abrir a grade de 3000 (Todos os jogos): da chamada até o segundo quadro
    // a varredura de fundo do boot (afterReveal) redesenha a Biblioteca: a grade só é medida depois dela
    await W(8000);
    await fecharQuemJoga();
    FORK_CONSOLE.goSection('library'); await W(800);
    const abaTodos = document.querySelector('[data-ltab="all"]');
    if (!abaTodos) { out.erro = 'aba Todos os jogos não apareceu na Biblioteca do Console'; out.estado = quadroDoHub(); return out; }
    let a = performance.now(); abaTodos.click(); await quadro();
    out._abaTodos = { abas: [...document.querySelectorAll('[data-ltab]')].map(b => b.getAttribute('data-ltab') + (b.classList.contains('sel') ? '*' : '')), estantes: BS_FORK_BRIDGE.getShelves().length, tema: hub.getTheme() };
    out.grade_ms = +(performance.now() - a).toFixed(1);
    await W(1200);
    // a grade desenha só as linhas na tela (console-vgrid.js): a conta de jogos é a do título, os quadros no DOM vão no relatório
    out.cards = document.querySelectorAll('.fkl-tile').length;
    const cnt = document.querySelector('.fkl-count');
    out.jogos = cnt ? parseInt(cnt.getAttribute('aria-label'), 10) : 0;
    const gradeOk = out.jogos === 3000 && out.cards > 0;
    if (!gradeOk) { out.estado = quadroDoHub(); out.avisos.push(`a grade mostrou ${out.jogos} jogos (${out.cards} quadros), não 3000; grade, D-pad e long tasks ficam sem medida`); out.grade_ms = null; }
    if (gradeOk) {
      // 2. passo do D-pad com long tasks observadas: 20 passos espaçados
      const longas = [];
      let obs = null;
      try { obs = new PerformanceObserver(l => l.getEntries().forEach(e => { if (e.duration > 50) longas.push(+e.duration.toFixed(0)); })); obs.observe({ type: 'longtask', buffered: false }); }
      catch { out.avisos.push('PerformanceObserver longtask indisponível'); }
      const t = [];
      for (let i = 0; i < 20; i++) { a = performance.now(); tecla(i % 5 === 4 ? 'ArrowDown' : 'ArrowRight', document.body); t.push(performance.now() - a); await W(120); }
      await W(300);
      if (obs) obs.disconnect();
      const p = est(t); out.dpad_med_ms = p.med; out.dpad_p95_ms = p.p95;
      out.longtasks_qtd = obs ? longas.length : null; out.longtasks_ms = longas;
    }

    // 3. limpar a busca do Console: com "pokemon" digitado, do campo vazio até o segundo quadro (resultados redesenhados)
    if (FORK_CONSOLE.openSearch) {
      FORK_CONSOLE.openSearch('pokemon'); await W(600);
      const inp = document.querySelector('.fkc-search-input');
      if (inp) {
        inp.value = ''; a = performance.now(); inp.dispatchEvent(new Event('input', { bubbles: true })); await quadro();
        out.limpar_busca_ms = +(performance.now() - a).toFixed(0);
      } else out.avisos.push('campo da Busca do Console não encontrado');
      FORK_CONSOLE.openSearch(); await W(400); // abrir de novo com a busca aberta fecha
    } else out.avisos.push('FORK_CONSOLE.openSearch indisponível');
    if (FORK_CONSOLE.goSection) FORK_CONSOLE.goSection('home');
    await W(400);

    // 4. troca de seção no tema Console (tecla E = RB), do keydown ao segundo quadro
    const temas = (hub.THEMES || []).map(x => (x && x.id) || x);
    if (temas.includes('console')) {
      await hub.setTheme('console', false);
      const montou = await esperar(() => window.FORK_CONSOLE && window.FORK_CONSOLE.isMounted && window.FORK_CONSOLE.isMounted(), 5000);
      await W(800);
      if (montou) {
        const ts = [];
        for (let i = 0; i < 8; i++) { a = performance.now(); tecla('e', document.body); await quadro(); ts.push(performance.now() - a); await W(250); }
        out.console_secao_ms = est(ts).med;
      } else out.avisos.push('tema Console não montou em 5 s');
    } else out.avisos.push('tema Console indisponível em FORK_HUB.THEMES');
  } catch (e) {
    out.erro = String(e && e.stack || e).slice(0, 300);
  } finally {
    BS_FORK_BRIDGE.getShelves = shelvesOrig;
    try { if (temaOrig && hub.getTheme() !== temaOrig) hub.setTheme(temaOrig, false); } catch (e) { out.avisos.push('tema não voltou: ' + e.message); }
    await W(600);
    try { if (layoutOrig && hub.getLayout() !== layoutOrig) hub.setLayout(layoutOrig, false); } catch (e) { out.avisos.push('layout não voltou: ' + e.message); }
    await W(600);
    out.restaurado = { layout: hub.getLayout() === layoutOrig, tema: !temaOrig || hub.getTheme() === temaOrig };
  }
  return out;
})()
