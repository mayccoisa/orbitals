'use strict';
// [FORK] Testes da regra de sessões curtas (< 5 min) na nuvem (docs/SESSOES-CURTAS-NUVEM-PLAN.md).
// - Por padrão, sessões < 300 s ficam apenas locais e NÃO entram no payload do Hub Cloud.
// - Quando marcadas com setSessionCloudInclude(..., true), passam a entrar no payload do Hub Cloud,
//   mudam cloudSyncStatus de 'short' para 'pending' e recebem syncedAt ao sincronizar.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const activity = require('../../main/fork/activity');
const { createHubSyncManager, MIN_SESSION_SECONDS } = require('../../main/fork/hub-sync');

function mkTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'orb-short-sess-'));
}

test('sessão < 5 min fica local por padrão, mas sobe para a nuvem quando marcada com includeInCloud', async () => {
  const dir = mkTempDir();
  try {
    activity.init({ userDataDir: dir, log: () => {} });
    const start1 = Date.now() - 120000;
    activity.onStart('steam-4019220', { systemId: 'pc', title: 'Dressmaker' }, start1);
    const shortRec = activity.onEnd(start1 + 120000, 1); // 2 min (< 300 s)
    assert.ok(shortRec);
    assert.equal(shortRec.durationSec, 120);
    assert.equal(shortRec.includeInCloud, undefined);

    // Status padrão é 'short'
    const stBefore = activity.cloudSyncStatus(shortRec, { hubLinked: true });
    assert.equal(stBefore.status, 'short');

    const sentPayloads = [];
    const hub = createHubSyncManager({
      dataDir: dir,
      autoImportPlaynite: false,
      getShelves: () => [{ id: 'pc', name: 'PC', games: [{ id: 'steam-4019220', title: 'Dressmaker', source: 'steam', appid: '4019220', installed: true }] }],
      getCfg: () => ({ ui: {} }),
      getHistory: () => ({}),
      getSessions: () => activity.load().sessions,
      hardwareProbe: async () => ({}),
      onSessionsPushed: ts => activity.markSessionsSynced(ts, MIN_SESSION_SECONDS),
      httpClient: async (_url, opts) => {
        if (opts && opts.bodyBuffer) {
          try { sentPayloads.push(JSON.parse(opts.bodyBuffer.toString('utf8'))); } catch {}
        }
        return { status: 200, text: '{"ok":true}' };
      },
      log: () => {}
    });
    hub.saveConfig({ hubUrl: 'https://hub.example.workers.dev', hubKey: 'test_key_short_1', hubEnabled: true });

    // 1. Push inicial: sessão < 5 min NÃO entra no payload
    const push1 = await hub.pushNow({ full: true, origin: 'manual' });
    assert.equal(push1.ok, true);
    assert.equal(push1.sentSessions, 0, 'sessão < 5 min fica fora do export por padrão');

    // 2. Usuário escolhe enviar essa sessão curta para a nuvem
    const updated = activity.setSessionCloudInclude('steam-4019220', start1, true);
    assert.ok(updated);
    assert.equal(updated.includeInCloud, true);
    assert.equal(activity.cloudSyncStatus(updated, { hubLinked: true }).status, 'pending');
    assert.equal(activity.cloudSyncStatus(updated, { hubLinked: false }).status, 'local');

    // Cria também uma segunda sessão curta SEM opt-in (não deve subir nem receber syncedAt)
    const start2 = Date.now() - 60000;
    activity.onStart('steam-4019220', { systemId: 'pc', title: 'Dressmaker' }, start2);
    activity.onEnd(start2 + 45000, 1);

    // 3. Novo push: agora a sessão curta marcada entra no payload e recebe syncedAt
    sentPayloads.length = 0;
    const push2 = await hub.pushNow({ full: true, origin: 'manual' });
    assert.equal(push2.ok, true);
    assert.equal(push2.sentSessions, 1, 'sessão curta marcada com includeInCloud sobe no export');
    const gameBatch = sentPayloads.find(p => Array.isArray(p.jogos) && p.jogos.length > 0);
    assert.ok(gameBatch, 'payload de jogos enviado');
    assert.equal(gameBatch.jogos[0].sessoes.length, 1);
    assert.equal(gameBatch.jogos[0].sessoes[0].segundos, 120);

    const rich = activity.richOverview({ days: 30 });
    const sOptIn = rich.recentSessions.find(x => x.startedAt === start1);
    const sLocal = rich.recentSessions.find(x => x.startedAt === start2);
    assert.ok(sOptIn && sOptIn.includeInCloud === true && sOptIn.syncedAt > 0, 'sessão marcada recebeu syncedAt');
    assert.ok(sLocal && sLocal.includeInCloud === false && sLocal.syncedAt === 0, 'sessão sem opt-in continua apenas local');

    // Persiste em disco após recarregar
    activity.init({ userDataDir: dir, log: () => {} });
    const reloaded = activity.load().sessions.find(x => x.startedAt === start1);
    assert.equal(reloaded.includeInCloud, true);
    assert.ok(reloaded.syncedAt > 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('setSessionCloudInclude rejeita entradas inválidas e encontra sessão com pequena diferença de timestamp', () => {
  const dir = mkTempDir();
  try {
    activity.init({ userDataDir: dir, log: () => {} });
    assert.equal(activity.setSessionCloudInclude('', 1000, true), null);
    assert.equal(activity.setSessionCloudInclude('steam-1', 0, true), null);
    assert.equal(activity.setSessionCloudInclude('steam-inexistente', Date.now(), true), null);

    const start = Date.now() - 90000;
    activity.onStart('steam-123', { systemId: 'pc', title: 'Indie' }, start);
    activity.onEnd(start + 90000, 1);

    // Tolerância de 5s no startedAt
    const found = activity.setSessionCloudInclude('steam-123', start + 5000, true);
    assert.ok(found && found.includeInCloud === true);

    // Permite desmarcar enquanto não sincronizou
    const unchecked = activity.setSessionCloudInclude('steam-123', start, false);
    assert.ok(unchecked && !unchecked.includeInCloud);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
