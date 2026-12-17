// Notificações nos dois modos. O aviso de conquista é uma janela própria do processo principal, a mesma nos dois.
// O que o caso prova: com o jogo aberto (onGameStart real) e "Silenciar em jogo" no padrão, a primeira conquista
// passa pelo onEvent real do gerenciador e abre a janela do aviso (toast.html), sem cair em "suprimidos".
// O que ele NÃO prova: a detecção na Steam (UserGameStats/Web API); o desbloqueio entra a partir do onEvent.

const TOCA = ['main/fork/notifications', 'main/fork/achievement-toast', 'main/fork/achievements', 'main/fork/index', 'renderer/fork/achievements/toast'];

async function primeiraConquista(page, h) {
  const { app, sleep } = h;
  const r = await app.evaluate(async () => {
    if (!global.__e2eAch || !global.__e2eCache) return { erro: 'gancho-main.cjs não carregou' };
    const idx = Object.values(global.__e2eCache).find(m => /main[\\/]fork[\\/]index\.js$/.test(m.id));
    if (!idx) return { erro: 'main/fork/index.js fora do cache' };
    idx.exports.onGameStart('e2e-primeira-conquista');
    const settings = await Promise.resolve(global.__e2eAch.inst.getSettings());
    global.__e2eAch.onEvent({
      type: 'unlock',
      game: { id: 'e2e-primeira-conquista', title: 'E2E Alfa', total: 12, provider: 'Steam' },
      achievement: { id: 'FIRST', name: 'Primeiro passo', description: 'Desbloqueie a primeira conquista do perfil.', rarity: 72.4, icon: '' },
      settings
    });
    return { ok: true };
  });
  if (r.erro) return r.erro;
  let toast = null; const t0 = Date.now();
  while (Date.now() - t0 < 6000) { toast = app.windows().find(w => /toast\.html/.test(w.url())); if (toast) break; await sleep(150); }
  const d = await page.evaluate(`boxshelf.fork.notificationsList({}).then(d => ({ suprimidos: d.suppressedCount, dndInGame: d.dndInGame, inGame: d.inGame }))`);
  await app.evaluate(() => { const idx = Object.values(global.__e2eCache).find(m => /main[\\/]fork[\\/]index\.js$/.test(m.id)); if (idx.exports.onGameUndo) idx.exports.onGameUndo(); }).catch(() => {});
  if (!toast) return `o aviso da conquista não abriu (suprimidos ${d.suprimidos}, dndInGame ${d.dndInGame}, inGame ${d.inGame})`;
  return d.suprimidos ? `o aviso abriu mas a central contou ${d.suprimidos} suprimido(s)` : null;
}

export const FLUXOS_NOTIFICACOES = [
  {
    id: 'fluxo-desk-conquista-aviso', tema: 'padrao', toca: TOCA,
    descricao: 'Desktop: a primeira conquista com o jogo aberto abre o aviso mesmo com Silenciar em jogo ligado',
    rodar: primeiraConquista
  },
  {
    id: 'fluxo-console-conquista-aviso', tema: 'console', toca: TOCA,
    descricao: 'Console: a primeira conquista com o jogo aberto abre o aviso mesmo com Silenciar em jogo ligado',
    rodar: primeiraConquista
  },
  {
    id: 'fluxo-console-notif-silenciar-em-jogo', tema: 'console', toca: ['renderer/fork/theme/console-notifications', 'main/fork/notifications', 'preload.js'],
    descricao: 'Console: a central tem Silenciar em jogo, alcançável pelo controle, e alterna a mesma chave dndInGame do Desktop',
    rodar: async (page, h) => {
      const { sleep, tecla } = h;
      const ler = () => page.evaluate(`boxshelf.fork.notificationsList({}).then(d => d.dndInGame)`);
      // open() exige (rootEl, engine): abre pelo sino do cabeçalho, o mesmo caminho da pessoa
      // o sino alterna: só clica se a central não estiver aberta (um caso anterior pode tê-la deixado aberta)
      await page.evaluate(`(() => { if (document.querySelector('.fkc-notif-layer:not([hidden])')) return; const b = document.querySelector('[data-tool="notif"]'); if (b) b.click(); })()`);
      // a central monta assíncrona (notificationsList pelo IPC): espera o botão até 6 s
      let tem = false; for (let t = 0; t < 30 && !tem; t++) { tem = await page.evaluate(`!!document.querySelector('[data-cdnd-game]')`); if (!tem) await sleep(200); }
      if (!tem) return 'a central do Console não tem Silenciar em jogo';
      const antes = await ler();
      // controle: do Não perturbe, direita chega ao Silenciar em jogo; OK alterna
      let foco = null;
      for (let i = 0; i < 4 && foco !== 'n-dnd-game'; i++) {
        foco = await page.evaluate(`(() => { const a = document.querySelector('.fx-focus'); return a && a.getAttribute('data-fx-id'); })()`);
        if (foco === 'n-dnd-game') break;
        await tecla(page, i < 2 ? 'ArrowUp' : 'ArrowRight'); await sleep(250);
      }
      if (foco !== 'n-dnd-game') return `o foco do controle não chega ao Silenciar em jogo (parou em ${foco})`;
      await tecla(page, 'Enter'); await sleep(700);
      const depois = await ler();
      if (depois === antes) return 'OK no Silenciar em jogo não mudou dndInGame';
      await tecla(page, 'Enter'); await sleep(700); // devolve o padrão para os casos seguintes
      const volta = await ler();
      await tecla(page, 'Escape'); await sleep(300);
      return volta === antes ? null : 'o segundo OK não devolveu dndInGame';
    }
  }
];
