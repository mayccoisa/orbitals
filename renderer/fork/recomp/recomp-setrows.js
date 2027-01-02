// [FORK] Configurações, Recompilações: "Atualizar todas" e a escolha "Recompilar depois de atualizar" jogo por jogo, iguais
// no Console e no Desktop (docs/RECOMP-SEM-LAUNCHER-PLAN.md, D4 e D6).
(function (root) {
  'use strict';
  const count = rc => (Number(((rc && rc.launcher) || {}).updates) || 0) + ((rc && rc.manual) || []).filter(g => g.update).length;

  function view(rc, busy, t) {
    const n = count(rc), st = ((rc && rc.updater) || {}).status || {};
    const running = !!(busy || st.running);
    return {
      running,
      sub: running ? t('Atualizando em segundo plano. Dá para continuar usando o Orbitals.')
        : n ? t({ one: '1 recompilação com versão nova', other: '{n} recompilações com versão nova' }, { n }) : t('Nenhuma versão nova encontrada'),
      btn: running ? t('Cancelar') : t('Atualizar')
    };
  }

  // um jogo por linha: chave para quem dá para recompilar, "Escolher" para quem ainda não tem o arquivo original
  function games(rc, t) {
    const list = ((rc && rc.rebuild) || []).map(g => {
      const need = (g.missing || [])[0];
      return {
        id: g.id, title: g.title, on: !!g.on, need: need ? need.id : '',
        sub: need ? t('Falta: {arquivo}', { arquivo: need.label || t('arquivo do jogo original') })
          : g.stale ? t('O jogo ainda é de uma versão mais antiga que os arquivos baixados')
            : g.on ? t('Recompila sozinho depois de atualizar') : t('Só atualiza os arquivos')
      };
    });
    return list.sort((a, b) => (a.need ? 1 : 0) - (b.need ? 1 : 0) || String(a.title).localeCompare(String(b.title)));
  }

  async function updateAll(f, snap, busy, step, t) {
    if (!f.recompUpdateAll) return '';
    if (view(snap.recomp, busy, t).running) { await f.recompUpdateCancel(); return t('Cancelando a atualização das recompilações.'); }
    if (!count(snap.recomp)) return t('Nenhuma versão nova encontrada');
    try {
      const r = await step(() => f.recompUpdateAll());
      const ok = t({ one: '1 recompilação atualizada', other: '{n} recompilações atualizadas' }, { n: r.updated || 0 });
      return r.failed ? ok + ', ' + t({ one: '1 com erro', other: '{n} com erro' }, { n: r.failed }) + '.' : ok + '.';
    } finally {
      if (f.recompState) snap.recomp = await f.recompState();
    }
  }

  async function setGame(f, snap, id, t) {
    const g = ((snap.recomp || {}).rebuild || []).find(x => x.id === id);
    if (!g || !f.recompSetRebuild) return '';
    g.on = (await f.recompSetRebuild(id, !g.on)).on;
    return t('Preferência salva.');
  }

  // `act`: "recompFile:<jogo>:<arquivo>"
  async function pickFile(f, snap, act, t) {
    const [, id, input] = act.split(':');
    if (!f.recompPickInput) return '';
    const r = await f.recompPickInput(id, input);
    if (f.recompState) snap.recomp = await f.recompState();
    return r && r.ok ? t('Arquivo guardado.') : '';
  }

  function quiexSec(qx, busy, ui, t) {
    const s = qx || {};
    const sub = s.enabled === false
      ? t('Desativado')
      : s.found
        ? (s.root ? t({ one: '{n} jogo em {pasta}', other: '{n} jogos em {pasta}' }, { n: Number(s.games) || 0, pasta: ui.esc(s.root) }) : t({ one: '{n} jogo', other: '{n} jogos' }, { n: Number(s.games) || 0 }))
        : t('Não encontrado neste PC');
    const acts = ui.btn('quiexPick', s.found && s.enabled !== false ? t('Alterar pasta') : t('Adicionar pasta'))
      + (s.enabled !== false && s.found ? ui.btn('quiexRefresh', busy ? t('Atualizando…') : t('Atualizar')) + ui.btn('quiexRemove', t('Remover'), ' danger') : '');
    return ui.sec('Quiex Launcher', t('Jogos em desenvolvimento do seu Quiex Launcher, com capas e abertura direta.'), ui.card(ui.row('Quiex Launcher', sub, acts)));
  }

  async function quiexAct(act, f, snap, step, t) {
    if (act === 'quiexPick') {
      if (!f.quiexPickDir) return '';
      const r = await f.quiexPickDir();
      if (r && !r.canceled) snap.quiex = r;
      return r && r.canceled ? '' : t('Pasta do Quiex Launcher salva.');
    }
    if (act === 'quiexRefresh') {
      if (!f.quiexRefresh) return '';
      const r = await step(() => f.quiexRefresh());
      if (r) snap.quiex = r;
      return t('Quiex Launcher atualizado.');
    }
    if (act === 'quiexRemove') {
      if (!f.quiexRemoveDir) return '';
      const r = await f.quiexRemoveDir();
      if (r) snap.quiex = r;
      return t('Quiex Launcher removido da biblioteca.');
    }
    return '';
  }

  const api = { view, games, updateAll, setGame, pickFile, quiexSec, quiexAct };
  root.FORK_RECOMP_SETROWS = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
