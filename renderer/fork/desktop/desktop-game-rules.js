'use strict';
// [FORK] Página do jogo no Modo Desktop (fatia 1 do PAGINA-JOGO-DESKTOP-PLAN): regras puras, sem DOM.
// Barras dos últimos 14 dias, somas da semana e do mês, faixa de 4 números (D6, D9), etiquetas de estado (D8),
// checks de "Sua cópia" e ficha técnica. Fatia 2: ciclo das abas prontas e capturas agrupadas por dia.
// A tela (desktop-game.js) só desenha o que sai daqui.
(function (root) {
  const DAY = 86400e3;
  const TABS = [
    { id: 'overview', label: 'Visão geral', ready: true },
    { id: 'achievements', label: 'Conquistas', ready: true },
    { id: 'captures', label: 'Capturas', ready: true },
    { id: 'saves', label: 'Dados salvos', ready: true },
    { id: 'mods', label: 'Mods', ready: true },
    { id: 'manual', label: 'Manual & encartes', ready: true }
  ];
  const STATUS_LABEL = { 'Not Played': 'Não joguei', 'Plan to Play': 'Na fila', Playing: 'Jogando', 'On Hold': 'Em espera', Played: 'Jogado', Beaten: 'Zerado', Completed: '100%', Abandoned: 'Abandonado' };
  const WEEKDAY = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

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
      const t = startOfDay(first + i * DAY + DAY / 2);
      days.push({ dayMs: t, sec: 0, label: WEEKDAY[new Date(t).getDay()], isToday: t === today, pct: 0 });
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
    for (const x of days) x.pct = maxSec ? Math.max(4, Math.round((x.sec / maxSec) * 100)) : 0;
    return { days, weekSec, monthSec, maxSec };
  }

  // Dias desde a última partida em texto curto.
  function relDay(lastMs, nowMs) {
    if (!lastMs) return '';
    const days = Math.floor((startOfDay(Number(nowMs) || Date.now()) - startOfDay(lastMs)) / DAY);
    if (days <= 0) return 'Hoje';
    if (days === 1) return 'Ontem';
    if (days < 30) return `Há ${days} dias`;
    const months = Math.floor(days / 30);
    if (months < 12) return `Há ${months} ${months === 1 ? 'mês' : 'meses'}`;
    const years = Math.floor(days / 365);
    return `Há ${years} ${years === 1 ? 'ano' : 'anos'}`;
  }

  function fmtBytes(b) {
    const n = Number(b) || 0;
    if (n <= 0) return '';
    if (n < 1048576) return `${Math.max(1, Math.round(n / 1024))} KB`;
    if (n < 1073741824) return `${(n / 1048576).toFixed(0)} MB`;
    return `${(n / 1073741824).toFixed(1).replace('.', ',')} GB`;
  }

  // Faixa de 4 números (D6). Sem dado: o cartão fica, com texto curto e muted (D9).
  function statStrip({ totalSec = 0, sessions = 0, lastMs = 0, ach = null, sizeBytes = 0, notInstalled = false } = {}, fmtDuration, nowMs) {
    const fmt = typeof fmtDuration === 'function' ? fmtDuration : s => `${Math.round((s || 0) / 60)} min`;
    const hasAch = !!(ach && Number(ach.total) > 0);
    const size = fmtBytes(sizeBytes);
    return [
      { id: 'time', label: 'Tempo de jogo', value: totalSec > 0 ? fmt(totalSec) : 'Nunca jogado', sub: sessions > 0 ? `${sessions} ${sessions === 1 ? 'sessão' : 'sessões'}` : '', muted: !(totalSec > 0) },
      { id: 'last', label: 'Última vez', value: lastMs ? relDay(lastMs, nowMs) : 'Nunca jogado', sub: '', muted: !lastMs },
      { id: 'ach', label: 'Conquistas', value: hasAch ? `${Number(ach.earned) || 0} de ${Number(ach.total)}` : 'Sem conquistas', sub: hasAch ? `${Math.round(((Number(ach.earned) || 0) / Number(ach.total)) * 100)}%` : '', muted: !hasAch },
      { id: 'disk', label: 'No disco', value: notInstalled ? 'Não instalado' : (size || 'Sem tamanho'), sub: '', muted: notInstalled || !size }
    ];
  }

  // Etiquetas de estado (D8): só a que for verdade, nesta ordem.
  function stateTags({ status = '', fav = false, vault = false, manual = false, modsActive = 0 } = {}) {
    const out = [];
    if (STATUS_LABEL[status]) out.push({ id: 'status', label: STATUS_LABEL[status] });
    if (fav) out.push({ id: 'fav', label: 'Favorito' });
    if (vault) out.push({ id: 'vault', label: 'Save no Cofre' });
    if (manual) out.push({ id: 'manual', label: 'Manual' });
    if (modsActive > 0) out.push({ id: 'mods', label: modsActive === 1 ? '1 mod ativo' : `${modsActive} mods ativos` });
    return out;
  }

  // "Sua cópia": o que já está pronto para este jogo. Emulador só entra para ROM.
  // vault: true | false | null (ainda consultando o Cofre, que pode levar alguns segundos).
  // Não instalado (IMPORTAR-LOJAS-PLAN D3): o que existe é a posse na conta; instalação e Cofre ficam para depois.
  function copyChecks({ isRom = false, hasCover = false, vault = false, manual = false, emulatorName = '', hasEmulator = false, notInstalled = false, store = '' } = {}) {
    if (notInstalled) {
      return [
        { id: 'owned', label: 'Na conta', ok: true, sub: store || 'Steam' },
        { id: 'install', label: 'Instalação', ok: false, sub: `Abre a ${store || 'Steam'} para instalar` },
        { id: 'vault', label: 'Save no Cofre', ok: false, sub: 'Depois de instalar' }
      ];
    }
    const out = [
      { id: 'cover', label: 'Capa', ok: hasCover, sub: hasCover ? 'Capa definida' : 'Sem capa' },
      { id: 'vault', label: 'Save no Cofre', ok: vault === true, pending: vault === null, sub: vault === null ? 'Verificando…' : vault ? 'Com cópia de segurança' : 'Sem cópia ainda' },
      { id: 'manual', label: 'Manual', ok: manual, sub: manual ? 'Disponível para ler' : 'Sem manual' }
    ];
    if (isRom) out.push({ id: 'emu', label: 'Emulador', ok: !!hasEmulator, sub: hasEmulator ? (emulatorName || 'Configurado') : 'Não configurado' });
    return out;
  }

  // Ficha técnica a partir de game.info e da prateleira.
  function techFacts(game, shelf) {
    const g = game || {};
    const inf = g.info || {};
    const out = [];
    if (inf.dev) out.push(['Desenvolvedora', inf.dev]);
    if (inf.pub && inf.pub !== inf.dev) out.push(['Publicadora', inf.pub]);
    const year = String(inf.release || inf.year || '').slice(0, 4);
    if (/^\d{4}$/.test(year)) out.push(['Lançamento', year]);
    if (inf.genres) out.push(['Gêneros', String(inf.genres).split(';').map(x => x.trim()).filter(Boolean).slice(0, 3).join(', ')]);
    if (inf.players) out.push(['Jogadores', String(inf.players)]);
    if (g.region) out.push(['Região', g.region]);
    if (g.kind === 'rom' && shelf && shelf.emulatorName) out.push(['Emulador', shelf.emulatorName]);
    return out;
  }

  // Acha o jogo no Cofre: pelo id, senão pelo título normalizado.
  function findVaultEntry(res, game) {
    const all = res ? [...(res.entries || []), ...(res.external || [])] : [];
    const want = normKey(game && game.title);
    return all.find(x => x && x.id === (game && game.id)) || (want ? all.find(x => x && normKey(x.title) === want) : null) || null;
  }

  // LB/RB dão a volta só nas abas prontas (D10: as desativadas ficam de fora).
  function cycleTab(current, delta) {
    const ids = TABS.filter(t => t.ready).map(t => t.id);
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
      const t = Number(it.mtimeMs) || 0;
      const day = t ? startOfDay(t) : 0;
      let label = 'Sem data';
      if (day) {
        const diff = Math.round((today - day) / DAY);
        if (diff === 0) label = 'Hoje';
        else if (diff === 1) label = 'Ontem';
        else {
          const d = new Date(day);
          label = d.toLocaleDateString('pt-BR', d.getFullYear() === new Date(now).getFullYear() ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' });
        }
      }
      const last = groups[groups.length - 1];
      if (last && last.day === day) last.items.push({ ...it, idx });
      else groups.push({ day, label, items: [{ ...it, idx }] });
    });
    return groups;
  }

  const api = { TABS, cycleTab, groupCapturesByDay, playStats, relDay, fmtBytes, statStrip, stateTags, copyChecks, techFacts, findVaultEntry };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_DESKTOP_GAME_RULES = api;
})(typeof window !== 'undefined' ? window : globalThis);
