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
    if (temaOrig && temaOrig !== 'padrao') { await hub.setTheme('padrao', false); await W(800); }
    hub.setLayout('platform-hub', false);
    await W(1200);
    const home = document.querySelector('[data-mod=home]'); if (home) { home.click(); await W(500); }
    const plats = document.querySelector('[data-mod=platforms]');
    const quadroDoHub = () => ({ tema: hub.getTheme(), layout: hub.getLayout(), consoleMontado: !!(window.FORK_CONSOLE && FORK_CONSOLE.isMounted && FORK_CONSOLE.isMounted()), cardsPlataforma: document.querySelectorAll('.fk-plat-card').length, foco: document.activeElement ? (document.activeElement.className || document.activeElement.tagName) : null });
    if (!plats) { out.erro = 'aba Plataformas não apareceu no layout platform-hub'; out.estado = quadroDoHub(); return out; }
    plats.click(); await W(1500);

    // volta para "Toda a Biblioteca" (primeiro card)
    for (let i = 0; i < 8; i++) { const c = document.querySelectorAll('.fk-plat-card')[0]; if (!c || c.className.includes('sel')) break; tecla('ArrowRight'); await W(60); }

    // 1. abrir a grade de 3000: do Enter até o segundo quadro
    let a = performance.now(); tecla('Enter'); await quadro();
    out.grade_ms = +(performance.now() - a).toFixed(1);
    await W(1200);
    out.cards = document.querySelectorAll('.fk-game-card').length;
    // sem a grade cheia, os números de grade, D-pad e busca mediriam outra coisa: ficam sem medida
    const gradeOk = out.cards === 3000;
    if (!gradeOk) { out.estado = quadroDoHub(); out.avisos.push(`a grade mostrou ${out.cards} cards, não 3000; grade, D-pad, long tasks e busca ficam sem medida`); out.grade_ms = null; }
    if (gradeOk) {

    // 2. passo do D-pad com long tasks observadas: 20 passos espaçados
    const longas = [];
    let obs = null;
    try { obs = new PerformanceObserver(l => l.getEntries().forEach(e => { if (e.duration > 50) longas.push(+e.duration.toFixed(0)); })); obs.observe({ type: 'longtask', buffered: false }); }
    catch { out.avisos.push('PerformanceObserver longtask indisponível'); }
    const t = [];
    for (let i = 0; i < 20; i++) { a = performance.now(); tecla(i % 5 === 4 ? 'ArrowDown' : 'ArrowRight'); t.push(performance.now() - a); await W(120); }
    await W(300);
    if (obs) obs.disconnect();
    const p = est(t); out.dpad_med_ms = p.med; out.dpad_p95_ms = p.p95;
    out.longtasks_qtd = obs ? longas.length : null; out.longtasks_ms = longas;

    // 3. limpar busca: do input vazio até a grade cheia de novo
    const inp = document.getElementById('fkSearchInput');
    if (inp) {
      inp.focus(); inp.value = 'pokemon'; inp.dispatchEvent(new Event('input', { bubbles: true })); await W(600);
      const inp2 = document.getElementById('fkSearchInput');
      inp2.value = ''; a = performance.now(); inp2.dispatchEvent(new Event('input', { bubbles: true }));
      const ok = await esperar(() => document.querySelectorAll('.fk-game-card').length === 3000, 8000);
      out.limpar_busca_ms = ok ? +(performance.now() - a).toFixed(0) : null;
      if (!ok) out.avisos.push('a grade não voltou a 3000 cards em 8 s depois de limpar a busca');
      inp2.blur();
    } else out.avisos.push('campo de busca #fkSearchInput não encontrado');
    tecla('Escape'); await W(400);
    }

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
