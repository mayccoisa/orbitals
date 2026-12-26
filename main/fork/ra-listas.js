'use strict';
// [FORK] Lista completa de conquistas nos jogos retrô (docs/RETROACHIEVEMENTS-PLAN.md, D4): jogo na Biblioteca que tem
// conquistas no RetroAchievements mostra todas, mesmo sem nenhuma ganha. Uma varredura calma, um jogo por vez, parada
// enquanto um jogo roda. Só pede o que falta ou o que mudou; quem sabe o que falta é o main/fork/achievements.js.
function createRaListas({ prateleiras, progresso, temConsole, falta, buscar, gravar = async () => {}, ocupado = () => false, conta = () => '', aviso = () => {}, log = () => {}, passoMs = 1200, esperaMs = 15000 }) {
  let rodando = null, denovo = false, parado = false, timer = null, quando = 0;
  const dorme = ms => (ms > 0 ? new Promise(r => { const x = setTimeout(r, ms); if (x.unref) x.unref(); }) : Promise.resolve());
  const FATIA = 20; // casar os títulos com a lista do console é conta pura: 218 jogos de uma vez seguravam a janela por 0,4 s

  async function alvos() {
    const out = [];
    for (const shelf of prateleiras() || []) {
      if (!shelf || !temConsole(shelf.id)) continue;
      const roms = (shelf.games || []).filter(g => g && g.kind === 'rom' && g.title);
      if (!roms.length) continue;
      const prog = {}, titulos = [...new Set(roms.map(g => g.title))];
      try {
        for (let i = 0; i < titulos.length && !parado; i += FATIA) {
          Object.assign(prog, await progresso(shelf.id, titulos.slice(i, i + FATIA)));
          await new Promise(setImmediate);
        }
      } catch (e) { log('[fork:ra] lista de', shelf.id + ':', e.message); continue; }
      for (const g of roms) { const p = prog[g.title]; if (p && Number(p.total) > 0 && await falta(g.id, p)) out.push({ id: g.id, earned: Number(p.earned) || 0 }); }
    }
    return out.sort((a, b) => b.earned - a.earned); // os que a pessoa já jogou primeiro
  }

  function rodar() {
    if (!conta()) return Promise.resolve({ baixadas: 0 });
    if (rodando) { denovo = true; return rodando; }
    rodando = (async () => {
      let baixadas = 0;
      do {
        denovo = false;
        const quem = conta(), lista = await alvos();
        if (lista.length) log('[fork:ra] conquistas a baixar:', lista.length);
        let seguidas = 0;
        for (let i = 0; i < lista.length && !parado && !denovo; i++) {
          while (ocupado() && !parado) await dorme(esperaMs);
          if (parado || conta() !== quem) break; // trocou de perfil: a conta nova pede a rodada dela
          try { await buscar(lista[i].id); baixadas++; seguidas = 0; }
          catch (e) { log('[fork:ra] conquistas de um jogo:', e.message); if (++seguidas >= 5) break; } // site fora: fica para a próxima
          aviso({ feitos: i + 1, total: lista.length });
          await dorme(passoMs);
        }
        if (baixadas) await gravar();
      } while (denovo && !parado);
      return { baixadas };
    })().finally(() => { rodando = null; });
    return rodando;
  }
  // vale a hora mais cedo: a Biblioteca remontada (daqui a 1 min) não atrasa a conta que acabou de entrar
  function agendar(ms) {
    if (parado || (timer && quando <= Date.now() + ms)) return;
    clearTimeout(timer);
    quando = Date.now() + ms;
    timer = setTimeout(() => { timer = null; rodar().catch(e => log('[fork:ra] varredura:', e.message)); }, ms);
    if (timer.unref) timer.unref();
  }
  return { rodar, agendar, parar: () => { parado = true; clearTimeout(timer); } };
}

module.exports = { createRaListas };
