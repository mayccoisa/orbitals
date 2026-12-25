'use strict';
// [FORK] Página do jogo no Modo Desktop (fatia 1 do PAGINA-JOGO-DESKTOP-PLAN): regras puras, sem DOM.
// Barras dos últimos 14 dias, somas da semana e do mês, faixa de 4 números (D6, D9), etiquetas de estado (D8),
// checks de "Sua cópia" e ficha técnica. Fatia 2: ciclo das abas prontas e capturas agrupadas por dia.
// A tela (desktop-game.js) só desenha o que sai daqui.
(function (root) {
  // t() do núcleo; no node (testes) cai no texto pt com os parâmetros e o plural resolvidos
  const t = (k, p) => {
    if (root.FORK_I18N) return root.FORK_I18N.t(k, p);
    if (k && typeof k === 'object') k = p && +p.n === 1 ? k.one : k.other;
    return p ? String(k).replace(/\{(\w+)\}/g, (m, x) => p[x] != null ? p[x] : m) : k;
  };
  const loc = () => root.FORK_I18N && root.FORK_I18N.current() === 'en' ? 'en-US' : 'pt-BR';
  const DAY = 86400e3;
  const TABS = [
    { id: 'overview', get label() { return t('Visão geral'); }, ready: true },
    { id: 'achievements', get label() { return t('Conquistas'); }, ready: true },
    { id: 'captures', get label() { return t('Capturas'); }, ready: true },
    { id: 'saves', get label() { return 'Memory Card'; }, ready: true },
    { id: 'mods', get label() { return t('Mods'); }, ready: true },
    { id: 'manual', get label() { return t('Manual & encartes'); }, ready: true }
  ];
  const tabsOf = g => TABS.filter(x => !(g && (g.source === 'web' || g.installed === false) && (x.id === 'mods' || x.id === 'saves')));
  const STATUS_LABEL = { 'Not Played': () => t('Não joguei'), 'Plan to Play': () => t('Na fila'), Playing: () => t('Jogando'), 'On Hold': () => t('Em espera'), Played: () => t('Jogado'), Beaten: () => t('Zerado'), Completed: () => '100%', Abandoned: () => t('Abandonado') };
  const weekday = ms => new Date(ms).toLocaleDateString(loc(), { weekday: 'narrow' }); // D S T Q Q S S no pt

  const startOfDay = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const normKey = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '');

  // Sessões de activityByGame → 14 barras (a mais antiga primeiro, hoje por último) e as somas de semana e mês.
  // A sessão conta no dia em que começou. Semana começa no domingo (calendário brasileiro); mês, no dia 1.
  function playStats(recentSessions, nowMs) {
    const now = Number(nowMs) || Date.now();
    const today = startOfDay(now);
    const first = startOfDay(today - 13 * DAY + DAY / 2); // meio-dia evita erro de horário de verão
    const weekStart = startOfDay(today - new Date(today).getDay() * DAY + DAY / 2);
    const d = new Date(today); d.setDate(1);
    const monthStart = d.getTime();
    const days = [];
    for (let i = 0; i < 14; i++) {
      const ms = startOfDay(first + i * DAY + DAY / 2);
      days.push({ dayMs: ms, sec: 0, label: weekday(ms), isToday: ms === today, pct: 0 });
    }
    let weekSec = 0;
    let monthSec = 0;
    for (const s of Array.isArray(recentSessions) ? recentSessions : []) {
      const sec = Math.max(0, Number(s && s.durationSec) || 0);
      const at = Number(s && (s.startedAt || s.endedAt)) || 0;
      if (!sec || !at || at > now + DAY) continue;
      const day = startOfDay(at);
      if (day >= weekStart && day <= today) weekSec += sec;
      if (day >= monthStart && day <= today) monthSec += sec;
      const idx = days.findIndex(x => x.dayMs === day);
      if (idx >= 0) days[idx].sec += sec;
    }
    const maxSec = days.reduce((m, x) => Math.max(m, x.sec), 0);
    for (const x of days) x.pct = x.sec > 0 ? Math.max(4, Math.round((x.sec / maxSec) * 100)) : 0;
    return { days, weekSec, monthSec, maxSec };
  }

  // Dias desde a última partida em texto curto.
  function relDay(lastMs, nowMs) {
    if (!lastMs) return '';
    const days = Math.floor((startOfDay(Number(nowMs) || Date.now()) - startOfDay(lastMs)) / DAY);
    if (days <= 0) return t('Hoje');
    if (days === 1) return t('Ontem');
    if (days < 30) return t('Há {n} dias', { n: days });
    const months = Math.floor(days / 30);
    if (months < 12) return t({ one: 'Há 1 mês', other: 'Há {n} meses' }, { n: months });
    const years = Math.floor(days / 365);
    return t({ one: 'Há 1 ano', other: 'Há {n} anos' }, { n: years });
  }

  function fmtBytes(b) {
    const n = Number(b) || 0;
    if (n <= 0) return '';
    if (n < 1048576) return `${Math.max(1, Math.round(n / 1024))} KB`;
    if (n < 1073741824) return `${(n / 1048576).toFixed(0)} MB`;
    return `${(n / 1073741824).toLocaleString(loc(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} GB`;
  }

  // Faixa de 4 números (D6). Sem dado: o cartão fica, com texto curto e muted (D9).
  function statStrip({ totalSec = 0, sessions = 0, lastMs = 0, ach = null, sizeBytes = 0, notInstalled = false, web = false } = {}, fmtDuration, nowMs) {
    const fmt = typeof fmtDuration === 'function' ? fmtDuration : s => `${Math.round((s || 0) / 60)} min`;
    const hasAch = !!(ach && Number(ach.total) > 0);
    const size = fmtBytes(sizeBytes);
    return [
      { id: 'time', label: t('Tempo de jogo'), value: totalSec > 0 ? fmt(totalSec) : t('Nunca jogado'), sub: sessions > 0 ? t({ one: '1 sessão', other: '{n} sessões' }, { n: sessions }) : '', muted: !(totalSec > 0) },
      { id: 'last', label: t('Última vez'), value: lastMs ? relDay(lastMs, nowMs) : t('Nunca jogado'), sub: '', muted: !lastMs },
      { id: 'ach', label: t('Conquistas'), value: hasAch ? t('{n} de {total}', { n: Number(ach.earned) || 0, total: Number(ach.total) }) : t('Sem conquistas'), sub: hasAch ? `${Math.round(((Number(ach.earned) || 0) / Number(ach.total)) * 100)}%` : '', muted: !hasAch },
      web ? { id: 'disk', label: t('Onde roda'), value: t('No navegador'), sub: '', muted: false } : { id: 'disk', label: t('No disco'), value: notInstalled ? t('Não instalado') : (size || t('Sem tamanho')), sub: '', muted: notInstalled || !size }
    ];
  }

  // Etiquetas de estado (D8): só a que for verdade, nesta ordem.
  function stateTags({ status = '', fav = false, vault = false, manual = false, modsActive = 0 } = {}) {
    const out = [];
    if (STATUS_LABEL[status]) out.push({ id: 'status', label: STATUS_LABEL[status]() });
    if (fav) out.push({ id: 'fav', label: t('Favorito') });
    if (vault) out.push({ id: 'vault', label: t('Save no Cofre') });
    if (manual) out.push({ id: 'manual', label: t('Manual') });
    if (modsActive > 0) out.push({ id: 'mods', label: t({ one: '1 mod ativo', other: '{n} mods ativos' }, { n: modsActive }) });
    return out;
  }

  // "Sua cópia": o que já está pronto para este jogo. Emulador só entra para ROM.
  // vault: true | false | null (ainda consultando o Cofre, que pode levar alguns segundos).
  // Não instalado (IMPORTAR-LOJAS-PLAN D3): o que existe é a posse na conta; instalação e Cofre ficam para depois.
  function copyChecks({ isRom = false, hasCover = false, vault = false, manual = false, emulatorName = '', hasEmulator = false, notInstalled = false, store = '', web = false } = {}) {
    if (notInstalled) {
      return [
        { id: 'owned', label: t('Na conta'), ok: true, sub: store || 'Steam' },
        { id: 'install', label: t('Instalação'), ok: false, sub: t('Abre a {loja} para instalar', { loja: store || 'Steam' }) },
        { id: 'vault', label: t('Save no Cofre'), ok: false, sub: t('Depois de instalar') }
      ];
    }
    const out = [
      { id: 'cover', label: t('Capa'), ok: hasCover, sub: hasCover ? t('Capa definida') : t('Sem capa') },
      { id: 'vault', label: t('Save no Cofre'), ok: vault === true, pending: vault === null, sub: vault === null ? t('Verificando…') : vault ? t('Com cópia de segurança') : t('Sem cópia ainda') },
      { id: 'manual', label: t('Manual'), ok: manual, sub: manual ? t('Disponível para ler') : t('Sem manual') }
    ];
    if (web) return out.filter(x => x.id !== 'vault');
    if (isRom) out.push({ id: 'emu', label: t('Emulador'), ok: !!hasEmulator, sub: hasEmulator ? (emulatorName || t('Configurado')) : t('Não configurado') });
    return out;
  }

  // Ficha técnica a partir de game.info e da prateleira.
  function techFacts(game, shelf) {
    const g = game || {};
    const inf = g.info || {};
    const out = [];
    if (inf.dev) out.push([t('Desenvolvedora'), inf.dev]);
    if (inf.pub && inf.pub !== inf.dev) out.push([t('Publicadora'), inf.pub]);
    const year = String(inf.release || inf.year || '').slice(0, 4);
    if (/^\d{4}$/.test(year)) out.push([t('Lançamento'), year]);
    if (inf.genres) out.push([t('Gêneros'), String(inf.genres).split(';').map(x => x.trim()).filter(Boolean).slice(0, 3).join(', ')]);
    if (inf.players) out.push([t('Jogadores'), String(inf.players)]);
    if (g.region) out.push([t('Região'), g.region]);
    if (g.kind === 'rom' && shelf && shelf.emulatorName) out.push([t('Emulador'), shelf.emulatorName]);
    if (Number(g.lastUpdatedAt) > 0) {
      const dt = new Date(Number(g.lastUpdatedAt)).toLocaleString(loc(), { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      out.push([t('Última atualização'), dt]);
    }
    return out;
  }

  const SYS_ALIAS = { ps1: 'psx', switch: 'sw', switch2: 'sw2', gamecube: 'gc', '3ds': 'n3ds', ds: 'nds', xbox360: 'x360', genesis: 'megadrive', md: 'megadrive' };
  const normSys = s => {
    const k = String(s || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    return SYS_ALIAS[k] || k;
  };

  // Acha o jogo no Cofre: pelo id, senão pelo título normalizado, senão pelo cofre compartilhado do emulador da mesma plataforma (ex.: PPSSPP · SAVEDATA para jogos de PSP).
  function findVaultEntry(res, game, shelf) {
    const all = res ? [...(res.entries || []), ...(res.external || [])] : [];
    const want = normKey(game && game.title);
    const direct = all.find(x => x && x.id === (game && game.id))
      || (want ? all.find(x => x && normKey(x.title) === want) : null);
    if (direct) return direct;
    const rawSys = (shelf && shelf.id) || (game && (game.systemId || game.platform || (String(game.id || '').includes(':') ? String(game.id).split(':')[0] : ''))) || '';
    const sys = normSys(rawSys);
    if (!sys) return null;
    const emu = all.find(x => x && (x.storeKind === 'emulator' || String(x.id || '').startsWith('emu:')) && normSys(x.systemId) === sys);
    return emu ? { ...emu, sharedEmulator: true } : null;
  }

  // LB/RB dão a volta só nas abas prontas (D10: as desativadas ficam de fora).
  function cycleTab(current, delta, game) {
    const ids = tabsOf(game).filter(x => x.ready).map(x => x.id);
    const i = Math.max(0, ids.indexOf(current));
    return ids[(i + (delta < 0 ? -1 : 1) + ids.length) % ids.length];
  }

  // Capturas da página (mais recentes primeiro) em grupos por dia: Hoje, Ontem, "12 de novembro" (com o ano se não for
  // o atual). idx é a posição na lista original, para o visualizador andar na mesma ordem.
  function groupCapturesByDay(items, nowMs) {
    const now = Number(nowMs) || Date.now();
    const today = startOfDay(now);
    const groups = [];
    (Array.isArray(items) ? items : []).forEach((it, idx) => {
      if (!it || !(it.url || it.thumbUrl)) return;
      const ms = Number(it.mtimeMs) || 0;
      const day = ms ? startOfDay(ms) : 0;
      let label = t('Sem data');
      if (day) {
        const diff = Math.round((today - day) / DAY);
        if (diff === 0) label = t('Hoje');
        else if (diff === 1) label = t('Ontem');
        else {
          const d = new Date(day);
          label = d.toLocaleDateString(loc(), d.getFullYear() === new Date(now).getFullYear() ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' });
        }
      }
      const last = groups[groups.length - 1];
      if (last && last.day === day) last.items.push({ ...it, idx });
      else groups.push({ day, label, items: [{ ...it, idx }] });
    });
    return groups;
  }

  const api = { TABS, tabsOf, cycleTab, groupCapturesByDay, playStats, relDay, fmtBytes, statStrip, stateTags, copyChecks, techFacts, findVaultEntry };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_DESKTOP_GAME_RULES = api;
})(typeof window !== 'undefined' ? window : globalThis);
