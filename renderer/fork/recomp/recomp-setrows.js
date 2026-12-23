// [FORK] Configurações, Recompilações: "Atualizar todas" e "Compilar depois de atualizar", iguais no Console e no Desktop.
(function (root) {
  'use strict';
  const conf = rc => ((rc && rc.updater) || {}).config || {};
  const compiles = rc => conf(rc).autoCompileAfterUpdate !== false;
  const count = rc => (Number(((rc && rc.launcher) || {}).updates) || 0) + ((rc && rc.manual) || []).filter(g => g.update).length;

  function view(rc, busy, t) {
    const n = count(rc), st = ((rc && rc.updater) || {}).status || {};
    const running = !!(busy || st.running);
    return {
      running, compile: compiles(rc),
      sub: running ? t('Atualizando em segundo plano. Dá para continuar usando o Orbitals.')
        : n ? t({ one: '1 recompilação com versão nova', other: '{n} recompilações com versão nova' }, { n }) : t('Nenhuma versão nova encontrada'),
      btn: running ? t('Cancelar') : t('Atualizar'),
      compileSub: t('Quando o jogo precisa ser preparado e o arquivo original já está salvo')
    };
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

  async function setCompile(f, snap, t) {
    if (!f.recompUpdateConfig) return '';
    const config = await f.recompUpdateConfig({ autoCompileAfterUpdate: !compiles(snap.recomp) });
    const rc = snap.recomp || {};
    snap.recomp = Object.assign({}, rc, { updater: Object.assign({}, rc.updater, { config }) });
    return t('Preferência salva.');
  }

  const api = { view, updateAll, setCompile };
  root.FORK_RECOMP_SETROWS = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
