'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createNotificationsManager, formatSessionDuration } = require('../../main/fork/notifications');

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-notif-'));
}

test('formatSessionDuration formata corretamente em PT-BR', () => {
  assert.equal(formatSessionDuration(25), '< 1m');
  assert.equal(formatSessionDuration(60), '1m');
  assert.equal(formatSessionDuration(2700), '45m');
  assert.equal(formatSessionDuration(3600), '1h');
  assert.equal(formatSessionDuration(5040), '1h 24m');
});

test('push, list, markRead, dismiss e persistencia funcionam', async () => {
  const dir = makeTempDir();
  try {
    const toasts = [];
    const changes = [];
    const mgr = createNotificationsManager({
      dataDir: dir,
      onChanged: s => changes.push(s),
      onToast: t => toasts.push(t)
    });

    const r1 = mgr.push({
      category: 'achievement',
      title: 'Conquista desbloqueada',
      body: 'Mestre das Sombras · Hollow Knight',
      gameId: 'hollow-knight',
      showToast: true
    });
    assert.equal(r1.skipped, false);
    assert.equal(toasts.length, 1);

    mgr.push({
      category: 'system',
      title: 'Orbitals v1.6.0 disponível',
      body: 'Atualização pronta',
      dedupeKey: 'update:1.6.0'
    });
    // Duplicata dentro da janela deve ser ignorada
    const dup = mgr.push({
      category: 'system',
      title: 'Orbitals v1.6.0 disponível',
      dedupeKey: 'update:1.6.0'
    });
    assert.equal(dup.skipped, true);

    assert.equal(mgr.list().items.length, 2);
    assert.equal(mgr.list().unreadCount, 2);
    assert.equal(mgr.list({ category: 'games' }).items.length, 1);
    assert.equal(mgr.list({ category: 'system' }).items.length, 1);

    mgr.markRead({ id: r1.item.id });
    assert.equal(mgr.getSummary().unreadCount, 1);

    mgr.markRead({ all: true });
    assert.equal(mgr.getSummary().unreadCount, 0);

    await mgr.flush();

    // Recarrega do disco em nova instancia
    const mgr2 = createNotificationsManager({ dataDir: dir });
    assert.equal(mgr2.list().items.length, 2);
    assert.equal(mgr2.getSummary().unreadCount, 0);

    mgr2.dismiss({ id: r1.item.id });
    assert.equal(mgr2.list().items.length, 1);
    mgr2.dismiss({ all: true });
    assert.equal(mgr2.list().items.length, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// Conquista só é detectada com o jogo aberto (achievements.poll roda na sessão), então "Silenciar em jogo",
// ligado por padrão, calava toda conquista, inclusive a primeira do perfil. O aviso de conquista tem chave
// própria (toastEnabled). Decisão do dono (13/12/2026): a conquista aparece sempre, inclusive com o "Não perturbe".
test('conquista avisa sempre: durante o jogo, com dndInGame e com Nao perturbe ligados', () => {
  const dir = makeTempDir();
  try {
    const toasts = [];
    const mgr = createNotificationsManager({ dataDir: dir, onToast: t => toasts.push(t) });
    assert.equal(mgr.getSummary().dndInGame, true);
    mgr.setInGame(true);
    mgr.push({ category: 'achievement', title: 'Conquista desbloqueada', showToast: true, toastPayload: { type: 'unlock' } });
    assert.equal(toasts.length, 1);
    assert.equal(toasts[0].type, 'unlock');
    mgr.push({ category: 'achievement', title: 'Jogo 100% concluído', showToast: true, toastPayload: { type: 'complete' } });
    assert.equal(toasts.length, 2);
    mgr.setDnd({ dnd: true });
    mgr.push({ category: 'achievement', title: 'Conquista desbloqueada', showToast: true, toastPayload: { type: 'unlock' } });
    assert.equal(toasts.length, 3);
    // o "Não perturbe" continua calando o resto
    mgr.push({ category: 'update', title: 'Atualização', showToast: true, toastPayload: { type: 'update' } });
    assert.equal(toasts.length, 3);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('dndInGame silencia toasts durante o jogo mas exibe resumo pos-sessao', () => {
  const dir = makeTempDir();
  try {
    const toasts = [];
    const mgr = createNotificationsManager({
      dataDir: dir,
      onToast: t => toasts.push(t)
    });

    mgr.setInGame(true);
    mgr.push({
      category: 'capture',
      title: 'Captura salva',
      showToast: true
    });
    assert.equal(toasts.length, 0);
    assert.equal(mgr.getSummary().suppressedCount, 1);

    mgr.setInGame(false);
    mgr.push({
      category: 'session',
      title: 'Sessão encerrada · Hollow Knight',
      body: 'Tempo: 1h 10m · Conquistas: 2 · Capturas: 1',
      showToast: true,
      toastPayload: { type: 'session-summary' }
    });
    assert.equal(toasts.length, 1);
    assert.equal(toasts[0].type, 'session-summary');

    // DND manual silencia ate mesmo fora de jogo
    mgr.setDnd({ dnd: true });
    mgr.push({
      category: 'session',
      title: 'Sessão encerrada · Celeste',
      showToast: true
    });
    assert.equal(toasts.length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('meta pós-sessão é sanitizado, persistido em disco e descarta campos inválidos', async () => {
  const dir = makeTempDir();
  try {
    const mgr = createNotificationsManager({ dataDir: dir });
    const res = mgr.push({
      category: 'session',
      title: 'Sessão encerrada · Resident Evil 4',
      body: 'Tempo: 1h 42m · Conquistas: 3 · Capturas: 4',
      meta: {
        platformLabel: 'Steam',
        durationText: '1h 42m',
        achievementsText: '3',
        capturesText: '4',
        lastCaptureThumb: 'bsfile://caps/re4.jpg',
        saveSynced: true,
        evilNested: { x: 1 },
        unknownField: 'ignorado'
      }
    });
    assert.equal(res.item.meta.platformLabel, 'Steam');
    assert.equal(res.item.meta.saveSynced, true);
    assert.equal(res.item.meta.evilNested, undefined);
    assert.equal(res.item.meta.unknownField, undefined);
    await mgr.flush();

    const mgr2 = createNotificationsManager({ dataDir: dir });
    const listed = mgr2.list({ category: 'games' }).items;
    assert.equal(listed.length, 1);
    assert.deepEqual(listed[0].meta, {
      platformLabel: 'Steam',
      durationText: '1h 42m',
      achievementsText: '3',
      capturesText: '4',
      lastCaptureThumb: 'bsfile://caps/re4.jpg',
      saveSynced: true
    });

    const withTimes = mgr.push({
      category: 'session',
      title: 'Sessão encerrada · Hades',
      gameId: 'steam-1145360',
      meta: {
        durationText: '30m',
        startedAt: 1795800000123.4,
        endedAt: 1795801800456.8
      }
    });
    assert.equal(withTimes.item.meta.startedAt, 1795800000123);
    assert.equal(withTimes.item.meta.endedAt, 1795801800457);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
