'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { buildToastPayload } = require('../../main/fork/achievement-toast');
const { createNotificationsManager } = require('../../main/fork/notifications');
const { ensureDesktopShortcut } = require('../../main/fork/desktop-shortcut');

function tmp(prefix) { return fs.mkdtempSync(path.join(os.tmpdir(), prefix)); }
function rm(dir) { fs.rmSync(dir, { recursive: true, force: true }); }

test('notifications + achievement-toast: generic notification toast renders real title and body instead of blank "Notificação"', () => {
  const dir = tmp('orbitals-notif-toast-');
  const received = [];
  try {
    const mgr = createNotificationsManager({
      dataDir: dir,
      onToast: ev => received.push(ev)
    });
    mgr.push({
      category: 'system',
      title: 'Atualização disponível',
      body: 'Orbitals Game v1.21.0 pronta para instalar.',
      showToast: true
    });
    assert.equal(received.length, 1);
    const payload = buildToastPayload(received[0]);
    assert.equal(payload.generic, true);
    assert.equal(payload.title, 'Orbitals');
    assert.equal(payload.name, 'Atualização disponível');
    assert.equal(payload.description, 'Orbitals Game v1.21.0 pronta para instalar.');

    // Also works defensively if a caller passes only { type: 'notification', item }
    const legacyPayload = buildToastPayload({
      type: 'notification',
      item: { title: 'Download concluído', body: 'Hades II pronto para jogar.', thumb: 'bsfile:///a.jpg' }
    });
    assert.equal(legacyPayload.name, 'Download concluído');
    assert.equal(legacyPayload.description, 'Hades II pronto para jogar.');
    assert.equal(legacyPayload.icon, 'bsfile:///a.jpg');

    // Explicit toastPayload with custom kicker + name (e.g. Captura salva)
    const capPayload = buildToastPayload({
      type: 'notification',
      title: 'Captura salva',
      name: 'Hollow Knight',
      description: 'Nova captura registrada com sucesso.'
    });
    assert.equal(capPayload.title, 'Captura salva');
    assert.equal(capPayload.name, 'Hollow Knight');
  } finally { rm(dir); }
});

test('desktop-shortcut: creates Orbitals Game.lnk once using PORTABLE_EXECUTABLE_FILE and never recreates if user deletes it', async () => {
  const dir = tmp('orbitals-shortcut-');
  const desktop = path.join(dir, 'Desktop');
  const exe = path.join(dir, 'OrbitalsGame.exe');
  fs.mkdirSync(desktop, { recursive: true });
  fs.writeFileSync(exe, 'stub');
  try {
    const calls = [];
    const r1 = await ensureDesktopShortcut({
      dataDir: dir,
      desktopDir: desktop,
      isPackaged: true,
      platform: 'win32',
      isolatedTest: false,
      portableExe: exe,
      execPath: path.join(dir, 'temp-other.exe'),
      writeShortcutLink: (p, op, opts) => { calls.push({ p, op, opts }); return true; }
    });
    assert.equal(r1.ok, true);
    assert.equal(r1.created, true);
    assert.equal(calls.length, 1);
    assert.equal(path.basename(calls[0].p), 'Orbitals Game.lnk');
    assert.equal(calls[0].opts.target, exe, 'prefers PORTABLE_EXECUTABLE_FILE over temp execPath');

    // Second run: even though .lnk does not exist on disk (user deleted it), marker prevents recreating
    const r2 = await ensureDesktopShortcut({
      dataDir: dir,
      desktopDir: desktop,
      isPackaged: true,
      platform: 'win32',
      isolatedTest: false,
      portableExe: exe,
      writeShortcutLink: () => { calls.push('unexpected'); return true; }
    });
    assert.equal(r2.skipped, 'already-done');
    assert.equal(calls.length, 1);

    // Skips in dev or isolated test
    const r3 = await ensureDesktopShortcut({ dataDir: dir, desktopDir: desktop, isPackaged: false, platform: 'win32', isolatedTest: false, writeShortcutLink: () => true });
    assert.equal(r3.skipped, 'env');
    const r4 = await ensureDesktopShortcut({ dataDir: dir, desktopDir: desktop, isPackaged: true, platform: 'win32', isolatedTest: true, writeShortcutLink: () => true });
    assert.equal(r4.skipped, 'env');
  } finally { rm(dir); }
});
