// Orbitals · Configurações do Console: linhas de lojas, jogos locais, emuladores, recompilações e conquistas.
// Só dado: a ação de cada linha roda em console-settings-native.js, que passa o contexto (cfg, snap, busy).
(function (root) {
  'use strict';
  const PC_STORES = [['epic', 'Epic Games'], ['gog', 'GOG Galaxy'], ['xbox', 'Xbox (Microsoft Store)'], ['ubisoft', 'Ubisoft Connect'], ['ea', 'EA app']];

  function rows(page, { cfg, snap, busy, base, lojasCtx, t }) {
    const RA_STATE = { ok: t('Conectado'), 'signed-out': t('Sem login'), off: t('Conquistas desligadas'), 'other-user': t('Outra conta'), unknown: t('Não verificado') };
    if (page === 'stores') {
      const out = [];
      const st = cfg.steam || {};
      out.push({ section: t('Lojas de PC'), id: 'sw:steam.enabled', cfg: 'steam.enabled', type: 'toggle', title: 'Steam', sub: t('Lê os jogos instalados pela Steam'), on: st.enabled !== false });
      out.push({ id: 'steamPath', cfg: 'steam.path', type: 'action', title: t('Pasta da Steam'), sub: st.path || 'Detectada automaticamente', btn: t('Escolher') });
      out.push({ id: 'sw:steam.hideTools', cfg: 'steam.hideTools', type: 'toggle', title: t('Esconder ferramentas da Steam'), sub: t('Tira Proton, redistribuíveis e servidores da biblioteca'), on: st.hideTools !== false });
      const pc = cfg.pc || {};
      PC_STORES.forEach(([k, n]) => out.push({ id: `sw:pc.${k}`, cfg: `pc.${k}`, type: 'toggle', title: n, sub: t('Mostra os jogos instalados por esta loja'), on: pc[k] !== false }));
      // Contas das lojas (IMPORTAR-LOJAS-PLAN D7): textos e ações em util/lojas-contas.js
      const C = root.FORK_LOJAS_CONTAS;
      if (C && snap.contas) C.STORES.forEach(([id], i) => {
        const v = C.view(snap.contas, id), on = busy['lc:' + id];
        out.push({ section: i ? '' : t('Contas das lojas'), id: `lc:${v.act}:${id}`, cfg: 'lojas.conta', type: 'action', title: v.name, sub: (v.warn ? '▲ ' : '') + v.sub, btn: on === 'entrar' ? t('Entrando…') : on === 'atualizar' ? t('Atualizando…') : v.btn });
        if (v.sair) out.push({ id: `lc:sair:${id}`, cfg: 'lojas.sair', type: 'action', title: t('Desconectar a {loja}', { loja: v.name }), sub: t('Tira da Biblioteca os não instalados desta loja'), btn: t('Desconectar') });
      });
      // Jogos não instalados (IMPORTAR-LOJAS-PLAN D15): mesmo valor do controle de dentro da biblioteca (ctx do Console).
      const LR = root.FORK_LOJAS_RULES;
      const libs = LR ? LR.settingsRows(lojasCtx(), LR.accountStores((snap.steamDl && snap.steamDl.config) || {}, snap.contas)) : [];
      if (libs.length) libs.forEach((l, i) => out.push({ section: i === 0 ? t('Jogos não instalados') : '', id: `ni:${l.id}`, cfg: 'lojas.notInstalled', type: 'toggle', title: l.name, sub: t('Mostrar não instalados · {loja}', { loja: l.sub }), on: l.on }));
      else out.push({ section: t('Jogos não instalados'), id: 'niVazio', cfg: 'lojas.notInstalled', type: 'note', title: t('Nenhuma loja com conta ainda'), sub: t('Aparece aqui quando você entra na conta de uma loja.') });
      return out;
    }
    if (page === 'local') {
      const loc = snap.local || {};
      const pastas = Array.isArray(loc.pastas) ? loc.pastas : [];
      return [
        ...(pastas.length ? pastas.map((p, i) => ({ section: i ? '' : t('Jogos locais'), id: `rmlocal:${p}`, cfg: 'local.folders', type: 'action', title: base(p) || p, sub: p, btn: t('Remover') }))
          : [{ section: t('Jogos locais'), id: 'localVazio', type: 'note', title: t('Nenhuma pasta monitorada ainda'), sub: t('Adicione a pasta onde ficam seus jogos de PC.') }]),
        { id: 'localAdd', cfg: 'local.addFolder', type: 'action', title: t('Adicionar pasta'), sub: t('Jogo novo copiado nela aparece sozinho'), btn: t('Adicionar') },
        { id: 'localScan', cfg: 'local.scan', type: 'action', title: t('Procurar jogos nas pastas'), sub: t('Confere as pastas monitoradas'), btn: busy.localScan ? t('Procurando…') : t('Procurar agora') },
        { id: 'localExe', cfg: 'local.addExe', type: 'action', title: t('Adicionar .exe'), sub: t('Escolha o programa de um jogo fora das pastas'), btn: t('Escolher') },
        { id: 'sw:local.tagDriveAsFeature', cfg: 'local.tagDriveAsFeature', type: 'toggle', title: t('Marcar a letra do HD nos jogos'), sub: t('Selo da unidade (HD D:, HD F:) para filtrar por disco'), on: !!loc.tagDriveAsFeature },
        ...(Array.isArray(loc.pastasFanGames) ? loc.pastasFanGames : []).map((p, i) => ({ section: i ? '' : t('Fan Games'), id: `fanRm:${p}`, cfg: 'local.fanFolders', type: 'action', title: base(p) || p, sub: p, btn: t('Remover') })),
        { section: (loc.pastasFanGames || []).length ? '' : t('Fan Games'), id: 'fanAdd', cfg: 'local.addFanFolder', type: 'action', title: t('Pasta de Fan Games'), sub: t('O que aparecer nela já entra na plataforma Fan Games'), btn: t('Adicionar') },
        { id: 'fanFind', cfg: 'local.findFan', type: 'action', title: t('Procurar fan games nos Jogos locais'), sub: t('Mostra os que parecem ser e você escolhe quais mover'), btn: t('Procurar') }
      ];
    }
    if (page === 'emu') {
      return [{ section: t('Emuladores'), id: 'sw:emuSetup.auto', cfg: 'emuSetup.auto', type: 'toggle', title: t('Ajuste automático dos emuladores'), sub: t('O Orbitals configura controle, tela cheia e gráficos de cada emulador ao abrir o jogo.'), on: (cfg.emuSetup || {}).auto !== false }];
    }
    if (page === 'recomp') {
      const rc = snap.recomp || {};
      const dirs = rc.dirs || [];
      const SR = typeof module !== 'undefined' && module.exports ? require('../recomp/recomp-setrows.js') : root.FORK_RECOMP_SETROWS;
      const up = SR.view(rc, busy.recompUpdAll, t);
      return [
        { section: t('Recompilações'), id: 'recompOpen', cfg: 'recomp.open', type: 'action', title: t('Abrir o launcher'), sub: rc.launcherPath ? base(rc.launcherPath) : 'Baixa e abre o RecompLauncher', btn: t('Abrir') },
        { id: 'recompPick', cfg: 'recomp.launcher', type: 'action', title: t('Escolher o launcher'), sub: t('Use um RecompLauncher que já está no PC'), btn: t('Escolher') },
        { id: 'recompUpdAll', cfg: 'recomp.updateAll', type: 'action', title: t('Atualizar todas as recompilações'), sub: up.sub, btn: up.btn },
        ...dirs.map(d => ({ id: `rmrecomp:${d}`, cfg: 'recomp.dirs', type: 'action', title: base(d) || d, sub: d, btn: t('Remover') })),
        { id: 'recompAdd', cfg: 'recomp.dirs', type: 'action', title: t('Adicionar pasta de recompilações'), sub: t('Pasta que o Orbitals acompanha'), btn: t('Adicionar') },
        ...SR.games(rc, t).map((g, i) => ({
          ...(i ? {} : { section: t('Recompilar depois de atualizar') }), cfg: 'recomp.game', title: g.title, sub: g.sub,
          ...(g.need ? { id: `recompFile:${g.id}:${g.need}`, type: 'action', btn: t('Escolher') } : { id: `sw:recomp.${g.id}`, type: 'toggle', on: g.on })
        }))
      ];
    }
    if (page === 'ach') {
      const ra = cfg.ra || {};
      const sd = (snap.steamDl && snap.steamDl.config) || {};
      const out = [
        { section: 'RetroAchievements', id: 'sw:ra.enabled', cfg: 'ra.enabled', type: 'toggle', title: t('Conquistas do RetroAchievements'), sub: t('Desbloqueia conquistas nos jogos retrô'), on: ra.enabled !== false },
        { id: 'txt:ra.user', cfg: 'ra.user', type: 'link', title: t('Usuário'), sub: t('Seu nome de usuário no site'), val: ra.user || t('Não preenchido') },
        { id: 'txt:ra.key', cfg: 'ra.key', type: 'link', title: t('Chave da Web API'), sub: t('Fica guardada e nunca volta para a tela'), val: ra.key ? t('Salva') : t('Não preenchida') },
        { id: 'raPlaynite', cfg: 'ra.playnite', type: 'action', title: t('Trazer do Playnite'), sub: t('Usa a conta que já está configurada no Playnite deste PC'), btn: busy.raPlaynite ? t('Trazendo…') : t('Trazer') },
        { id: 'raTest', cfg: 'ra.test', type: 'action', title: t('Testar conexão'), sub: busy.raMsg || 'Confere usuário e chave no site', btn: busy.raTest ? t('Testando…') : t('Testar') },
        { section: 'Steam', id: 'txt:steam.id', cfg: 'steam.id', type: 'link', title: 'SteamID64', sub: t('Número de 17 dígitos do seu perfil'), val: sd.steamId || t('Não preenchido') },
        { id: 'txt:steam.key', cfg: 'steam.key', type: 'link', title: t('Chave da Web API da Steam'), sub: t('Fica guardada e nunca volta para a tela'), val: sd.hasApiKey || sd.apiKey ? t('Salva') : t('Não preenchida') },
        { id: 'steamTest', cfg: 'steam.test', type: 'action', title: t('Testar conexão'), sub: busy.steamMsg || 'Busca seus jogos na Steam', btn: busy.steamTest ? t('Testando…') : t('Testar') },
        { id: 'achImport', cfg: 'ach.import', type: 'action', title: t('Importar histórico'), sub: t('Traz as conquistas que você já tinha'), btn: busy.achImport ? t('Importando…') : t('Importar') }
      ];
      const l = snap.raEmu;
      const groups = new Map();
      (l || []).filter(x => x && !['unsupported', 'no-emulator', 'no-ra'].includes(x.state)).forEach(x => {
        const k = x.emulator || x.emu || x.name || x.system;
        if (!groups.has(k)) groups.set(k, x);
      });
      const resumo = !l ? t('Ainda não verificado') : !groups.size ? t('Nenhum emulador com conquistas configurado')
        : [...groups.entries()].map(([k, x]) => `${base(k) || k}: ${RA_STATE[x.state] || t('Não verificado')}`).join(' · ');
      out.push({ section: t('Login nos emuladores'), id: 'raEmu', cfg: 'ra.emulators', type: 'action', title: t('Login nos emuladores'), sub: resumo, btn: busy.raEmu ? t('Verificando…') : t('Verificar de novo') });
      return out;
    }
    return [];
  }

  const out = { rows };
  if (typeof module !== 'undefined' && module.exports) module.exports = out;
  else root.FORK_CONSOLE_SETTINGS_PAGINAS = out;
})(typeof window !== 'undefined' ? window : globalThis);
