// Notificações nos dois modos. O aviso de conquista é uma janela própria do processo principal, a mesma nos dois.
// O que o caso prova: com o jogo aberto (onGameStart real) e "Silenciar em jogo" no padrão, a primeira conquista
// passa pelo onEvent real do gerenciador e abre a janela do aviso (toast.html), sem cair em "suprimidos".
// O que ele NÃO prova: a detecção na Steam (UserGameStats/Web API); o desbloqueio entra a partir do onEvent.

const TOCA = ['main/fork/notifications', 'main/fork/achievement-toast', 'main/fork/achievements', 'main/fork/steam-achievement-watch', 'main/fork/index', 'renderer/fork/achievements/toast'];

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

// Leva de três com 3 avisos ao mesmo tempo: os três abrem juntos, a platina fica por último, só um toca som e cada
// cartão sai com animação antes de a janela fechar.
async function levaDeConquistas(page, h) {
  const { app, sleep } = h;
  const r = await app.evaluate(async () => {
    const ach = global.__e2eAch;
    if (!ach) return { erro: 'gancho-main.cjs não carregou' };
    const settings = { ...(await ach.inst.getSettings()), toastMaxVisible: 3, toastSeconds: 4, toastVolume: 0, screenshotOnAchievement: false };
    const game = { libraryId: 'e2e-leva', title: 'E2E Alfa', total: 3, provider: 'Steam' };
    // imagem local pelo mesmo caminho do app: pasta achievement-art servida por bsfile:
    const req = process.getBuiltinModule('module').createRequire(Object.values(global.__e2eCache).find(m => /main[\\/]fork[\\/]index\.js$/.test(m.id)).id);
    const fsp = req('fs/promises'), path = req('path');
    const arte = path.join(ach.inst.artDir, 'steam-440-e8c90b021cb85cc9ffa64b28bbd7b3849b0b7e22.jpg');
    await fsp.mkdir(ach.inst.artDir, { recursive: true });
    const { nativeImage } = req('electron');
    const real = await req('./steam-achievement-watch').createIconCache({ dir: ach.inst.artDir, fetchImpl: fetch }).get('https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/440/e8c90b021cb85cc9ffa64b28bbd7b3849b0b7e22.jpg');
    if (!real) await fsp.writeFile(arte, nativeImage.createFromBitmap(Buffer.alloc(64 * 64 * 4, 200), { width: 64, height: 64 }).toJPEG(90)); // sem internet
    const icone = ach.fileUrl(arte);
    const um = (id, name, rarity) => ach.onEvent({ type: 'unlock', game, settings, achievement: { id, name, description: 'Descrição da conquista de teste.', rarity, icon: icone } });
    um('A', 'Primeiro passo', 72.4);
    ach.onEvent({ type: 'complete', game, settings });
    um('B', 'Ás dos céus', 4.2);
    return { ok: true };
  });
  if (r.erro) return r.erro;
  const avisos = () => app.windows().filter(w => /toast\.html/.test(w.url()));
  const t0 = Date.now();
  while (Date.now() - t0 < 6000 && avisos().length < 3) await sleep(50);
  const abertos = avisos();
  if (abertos.length !== 3) return `abriram ${abertos.length} avisos, esperados 3`;
  const dados = abertos.map(w => ({ w, d: JSON.parse(decodeURIComponent(new URL(w.url()).hash.slice(1))) }));
  const comSom = dados.filter(x => !x.d.mute);
  if (comSom.length !== 1 || !comSom[0].d.complete) return `som em ${comSom.length} aviso(s), esperado só na platina`;
  const alvo = dados.find(x => x.d.name === 'Ás dos céus');
  if (!alvo || alvo.d.trophy !== 'gold') return 'a conquista de 4,2% não veio como ouro';
  const img = await alvo.w.evaluate(async () => { const i = document.getElementById('icon'); for (let n = 0; n < 40 && !(i.naturalWidth && getComputedStyle(i).display !== 'none'); n++) await new Promise(r => setTimeout(r, 25)); return { src: i.src, w: i.naturalWidth, vis: getComputedStyle(i).display }; });
  if (!/^bsfile:/.test(img.src) || !img.w || img.vis === 'none') return `a imagem da conquista não apareceu no aviso (${JSON.stringify(img)})`;
  if (process.env.ORBITALS_PRINT_AVISO) await alvo.w.screenshot({ path: process.env.ORBITALS_PRINT_AVISO, omitBackground: false }).catch(() => {});
  let cheio = false, saindo = false;
  while (Date.now() - t0 < 9000) {
    const op = await alvo.w.evaluate(() => Number(getComputedStyle(document.getElementById('toast')).opacity)).catch(() => null);
    if (op === null) break;
    if (op === 1) cheio = true; else if (cheio && op < 1) saindo = true;
    await sleep(15);
  }
  if (!cheio) return 'o aviso não chegou a ficar opaco';
  if (!saindo) return 'o aviso fechou sem a animação de saída';
  const t1 = Date.now();
  while (avisos().length && Date.now() - t1 < 4000) await sleep(100);
  return avisos().length ? 'sobrou janela de aviso aberta' : null;
}

export const FLUXOS_NOTIFICACOES = [
  {
    id: 'fluxo-console-conquista-leva', tema: 'console', toca: TOCA,
    descricao: 'Console: três conquistas juntas abrem empilhadas, com um som só e saída animada',
    rodar: levaDeConquistas
  },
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
