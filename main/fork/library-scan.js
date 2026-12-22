'use strict';
// [FORK] Varredura da biblioteca (docs/VARREDURA-BIBLIOTECA-PLAN.md): uma fonte por vez, com andamento, e um registro no
// histórico (library-checks.js). Sem I/O aqui: quem chama passa como ler a biblioteca, a conta da Steam e as pastas locais.

const HOUR = 3600000;
// frequência (D1), por conta do Orbitals. 'abrir' e 'manual' não são intervalos: ver everyMs
const EVERY = { abrir: 0, h6: 6 * HOUR, h12: 12 * HOUR, dia: 24 * HOUR, semana: 168 * HOUR, manual: Infinity };
const DEFAULT_EVERY = 'dia';
const cleanEvery = v => (typeof v === 'string' && Object.hasOwn(EVERY, v) ? v : undefined);
// 'abrir': vence uma vez por execução do app
const everyMs = (every, last, bootAt) => (every === 'abrir' ? (last >= bootAt ? Infinity : 0) : EVERY[cleanEvery(every) || DEFAULT_EVERY]);

function createLibraryScan({
  systems = () => [], // consoles que serão lidos: [{ id, name }]
  hasSteam = () => false,
  hasLocal = () => false,
  scanLibrary, // relê tudo e devolve as estantes; chama step() a cada console
  steamAccount = async () => null, // { steamId, notInstalled: [{ appid, title }] } ou null (sem conta ligada)
  localCheck = async () => null, // resultado do autoCheck, com `achados` (jogos novos nas pastas, para escolher)
  checks,
  isGameRunning = () => false,
  onProgress = () => {},
  onChanged = () => {},
  log = () => {},
  now = () => Date.now()
}) {
  let run = null; // a varredura em curso
  let lastAt = 0; // fim da última nesta abertura, mesmo incompleta ou com falha
  let st = { running: false, tipo: '', startedAt: 0, fontes: [], result: null, error: '' };

  const view = () => ({ ...st, fontes: st.fontes.map(f => ({ ...f })), done: st.fontes.filter(f => f.estado === 'pronta').length, total: st.fontes.length });
  const emit = () => { try { onProgress(view()); } catch (e) { log('[fork:library-scan] progress failed:', e.message); } };
  const row = (id, nome, tipo) => {
    let f = st.fontes.find(x => x.id === id);
    if (!f) { f = { id, nome, tipo, estado: 'espera' }; st.fontes.push(f); }
    return f;
  };
  const set = (f, estado, extra) => { Object.assign(f, extra, { estado }); emit(); };

  // chamado pela montagem da biblioteca (main.js): shelf null = começou a ler este console
  function step(def, shelf) {
    if (!st.running || !def) return;
    const f = row('emu:' + def.id, def.name, 'emulador');
    if (!shelf) { set(f, 'lendo'); return; }
    const line = checks.peek([shelf])[0];
    set(f, 'pronta', line ? { ...line, estado: 'pronta' } : { conferidos: 0 });
  }

  async function work(tipo) {
    const startedAt = now();
    st = { running: true, tipo, startedAt, fontes: [], result: null, error: '' };
    for (const s of systems()) row('emu:' + s.id, s.name, 'emulador');
    if (hasSteam()) row('steam', 'Steam', 'steam');
    if (hasLocal()) row('local', 'Jogos Locais', 'local');
    emit();
    await checks.load(); // a foto anterior, para os números por console

    const shelves = (await scanLibrary()) || [];
    const keep = st.fontes.filter(f => f.tipo === 'emulador' && f.estado !== 'pronta');
    for (const f of keep) Object.assign(f, { estado: 'pronta', conferidos: 0 }); // console sem jogo nenhum: lido, vazio
    for (const line of checks.peek(shelves)) {
      if (line.tipo === 'emulador' && !st.fontes.some(f => f.id === line.id)) continue; // saiu das Configurações
      Object.assign(row(line.id, line.nome, line.tipo), line, { estado: line.tipo === 'steam' ? 'lendo' : 'pronta' });
    }
    emit();

    let conta = null;
    const steam = st.fontes.find(f => f.id === 'steam');
    if (steam && !isGameRunning()) {
      try { conta = await steamAccount(); } catch (e) { conta = { erro: true }; log('[fork:library-scan] Steam account:', e.message); }
    }
    if (steam) set(steam, 'pronta');

    let local = null;
    const loc = st.fontes.find(f => f.id === 'local');
    if (loc) {
      set(loc, 'lendo');
      if (!isGameRunning()) {
        try { local = await localCheck(); } catch (e) { log('[fork:library-scan] local games:', e.message); }
      }
      set(loc, 'pronta', local ? { conferidos: local.totalChecked } : { naoLida: true });
    }

    // sem Jogos Locais a conferência roda vazia só para gravar a data: a frequência é contada por ela
    if (!loc && !isGameRunning()) await localCheck().catch(e => log('[fork:library-scan] local games:', e.message));

    const ativas = systems().map(s => 'emu:' + s.id).concat(hasSteam() ? ['steam'] : []);
    const entry = await checks.record({ varredura: true, ativas, tipo, at: startedAt, local, shelves, conta, ms: now() - startedAt });
    st = { ...st, running: false, result: entry };
    emit();
    if (tipo === 'manual' || entry.fontes.some(f => f.tipo !== 'local' && (f.novos || f.sumidos || f.movidos))) onChanged();
    return { ok: true, entry, local };
  }

  function start({ tipo = 'manual' } = {}) {
    if (run) return run;
    if (isGameRunning()) return Promise.resolve({ ok: false, reason: 'game' });
    run = work(tipo === 'auto' ? 'auto' : 'manual').catch(e => {
      log('[fork:library-scan] failed:', e.message);
      st = { ...st, running: false, error: String(e.message || e) };
      emit();
      throw e;
    }).finally(() => { run = null; lastAt = now(); });
    return run;
  }

  return { start, step, state: view, lastAt: () => lastAt };
}

module.exports = { createLibraryScan, cleanEvery, everyMs, EVERY, DEFAULT_EVERY };
