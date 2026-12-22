'use strict';
// [FORK] Jogos Locais: conferência semanal em segundo plano (docs/JOGOS-LOCAIS-SAUDE-PLAN.md, fatia 4, D3).
//
// Custo zero no boot: o primeiro olhar espera firstDelayMs (timer unref), e só roda de verdade se a última conferência
// tem mais de uma semana. Nunca com jogo aberto: tenta de novo retryMs depois. Uma conferência por vez.
// Sem I/O aqui: quem chama passa a data da última (getLast), o trabalho (run) e o que fazer com o resultado (onResult).
// intervalMs pode ser uma função (frequência escolhida pelo usuário, VARREDURA-BIBLIOTECA D1); Infinity = só manual.

const WEEK_MS = 7 * 86400000;
const MAX_TIMEOUT_MS = 2 ** 31 - 1; // setTimeout acima disso dispara na hora

function createWeeklyCheck({
  getLast = () => 0,
  run,
  onResult = () => {},
  isGameRunning = () => false,
  log = () => {},
  intervalMs = WEEK_MS,
  firstDelayMs = 3 * 60000,
  retryMs = 10 * 60000,
  now = () => Date.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = t => clearTimeout(t)
} = {}) {
  let timer = null;
  let stopped = true;
  let running = false;
  let fails = 0; // falhas seguidas: espera 10 min, 1 h, 6 h (nunca varredura a cada 10 min sem fim)

  const unref = t => { if (t && typeof t.unref === 'function') t.unref(); return t; };

  function schedule(ms) {
    if (stopped) return;
    if (timer) clearTimer(timer);
    timer = unref(setTimer(() => { timer = null; tick(); }, Math.max(1000, Math.min(ms, MAX_TIMEOUT_MS))));
  }

  // quanto falta para a próxima (0 = já venceu)
  function dueIn() {
    const every = typeof intervalMs === 'function' ? intervalMs() : intervalMs;
    if (!Number.isFinite(every)) return Infinity;
    const last = Number(getLast()) || 0;
    if (last <= 0) return 0; // nunca conferiu: vence já (o primeiro olhar ainda espera firstDelayMs)
    return Math.max(0, last + every - now());
  }

  async function tick() {
    if (stopped || running) return;
    const wait = dueIn();
    if (wait > 0) { schedule(wait); return; }
    if (isGameRunning()) { schedule(retryMs); return; }
    running = true;
    let failed = false;
    try {
      const r = await run();
      fails = 0;
      if (!stopped) onResult(r);
    } catch (e) {
      failed = true;
      fails++;
      log('[fork:local-check] weekly check failed:', e && e.message);
    } finally {
      running = false;
    }
    // falhou ou não gravou a data: tenta de novo mais tarde, cada vez mais espaçado, nunca em laço
    const backoff = retryMs * [1, 6, 36][Math.max(0, Math.min(fails, 3) - 1)];
    schedule(dueIn() > 0 && !failed ? dueIn() : backoff);
  }

  function start() {
    if (!stopped) return;
    stopped = false;
    schedule(firstDelayMs);
  }

  // a frequência mudou (Configurações ou troca de conta): refaz a conta do próximo
  function reschedule() {
    if (!stopped && !running) schedule(Math.max(firstDelayMs, dueIn()));
  }

  function stop() {
    stopped = true;
    if (timer) clearTimer(timer);
    timer = null;
  }

  return { start, stop, reschedule, _tick: tick, _dueIn: dueIn };
}

module.exports = { createWeeklyCheck, WEEK_MS };
