'use strict';
// [FORK] First-run Desktop shortcut for packaged Windows builds (main/fork/desktop-shortcut.js).
// Runs once asynchronously after boot (stage 3) using Electron's native shell.writeShortcutLink.
// Respects user deletion: once marked in <dataDir>/desktop-shortcut.json, never recreates.

const fsp = require('fs/promises');
const path = require('path');
const { t } = require('./i18n'); // mensagem do botão Criar atalhos, pt e en

async function exists(p) {
  try { await fsp.access(p); return true; } catch { return false; }
}

async function resolveTargetExe({ portableExe = process.env.PORTABLE_EXECUTABLE_FILE, execPath = process.execPath } = {}) {
  const portable = String(portableExe || '').trim();
  if (portable && await exists(portable)) return portable;
  const fallback = String(execPath || '').trim();
  if (fallback && await exists(fallback)) return fallback;
  return '';
}

async function ensureDesktopShortcut({
  dataDir,
  desktopDir,
  isPackaged = false,
  platform = process.platform,
  isolatedTest = !!process.env.ORBITALS_DATA_DIR,
  portableExe = process.env.PORTABLE_EXECUTABLE_FILE,
  execPath = process.execPath,
  writeShortcutLink = null,
  shortcutName = 'Orbitals Game.lnk',
  description = 'Orbitals Game',
  log = () => {}
} = {}) {
  if (platform !== 'win32' || !isPackaged || isolatedTest) {
    return { ok: true, skipped: 'env' };
  }
  if (!dataDir || !desktopDir || typeof writeShortcutLink !== 'function') {
    return { ok: false, skipped: 'missing-deps' };
  }

  const markerPath = path.join(dataDir, 'desktop-shortcut.json');
  try {
    const raw = await fsp.readFile(markerPath, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && parsed.done) return { ok: true, skipped: 'already-done' };
  } catch (e) {
    if (e.code !== 'ENOENT') log('[fork:shortcut] marker unreadable:', e.message);
  }

  const target = await resolveTargetExe({ portableExe, execPath });
  if (!target) return { ok: false, skipped: 'no-target' };

  const lnkPath = path.join(desktopDir, shortcutName);
  let created = false;
  if (!(await exists(lnkPath))) {
    try {
      const ok = writeShortcutLink(lnkPath, 'create', {
        target,
        cwd: path.dirname(target),
        description,
        icon: target,
        iconIndex: 0
      });
      created = ok !== false;
    } catch (e) {
      log('[fork:shortcut] writeShortcutLink failed:', e.message);
      return { ok: false, error: e.message };
    }
  }

  try {
    const tmp = `${markerPath}.${process.pid}.tmp`;
    await fsp.mkdir(dataDir, { recursive: true });
    await fsp.writeFile(tmp, JSON.stringify({
      done: true,
      created,
      target,
      shortcutPath: lnkPath,
      createdAt: new Date().toISOString()
    }, null, 2), 'utf8');
    await fsp.rename(tmp, markerPath);
  } catch (e) {
    log('[fork:shortcut] marker write failed:', e.message);
  }

  return { ok: true, created, shortcutPath: lnkPath, target };
}

// [FORK] App instalado (docs/APP-INSTALADO-PLAN.md, fatia 1): o botão "Criar atalhos" das Configurações.
// Área de Trabalho e Menu Iniciar, sempre para o próprio exe do app empacotado; nada vem da tela.
// Pelo código (electron.exe .) não cria: o atalho mostraria "Electron" e a abertura lenta que o plano resolve.
function startMenuDir(env = process.env) {
  const appData = String(env.APPDATA || '').trim();
  return appData ? path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs') : '';
}

async function shortcutsState({
  isPackaged = false,
  platform = process.platform,
  isolatedTest = !!process.env.ORBITALS_DATA_DIR,
  portableExe = process.env.PORTABLE_EXECUTABLE_FILE,
  execPath = process.execPath,
  desktopDir = '',
  startMenuDir: menuDir = startMenuDir(),
  shortcutName = 'Orbitals Game.lnk'
} = {}) {
  const where = {
    desktop: desktopDir ? path.join(desktopDir, shortcutName) : '',
    startMenu: menuDir ? path.join(menuDir, shortcutName) : ''
  };
  const has = { desktop: !!where.desktop && await exists(where.desktop), startMenu: !!where.startMenu && await exists(where.startMenu) };
  const off = reason => ({ available: false, reason, target: '', has });
  if (platform !== 'win32') return off('platform');
  if (!isPackaged) return off('dev');
  if (isolatedTest) return off('test');
  const target = await resolveTargetExe({ portableExe, execPath });
  if (!target) return off('no-target');
  return { available: true, reason: '', target, has, where };
}

async function createShortcuts(opts = {}) {
  const { writeShortcutLink = null, description = 'Orbitals Game', log = () => {} } = opts;
  const st = await shortcutsState(opts);
  const none = { desktop: false, startMenu: false };
  if (!st.available) return { ok: false, reason: st.reason, created: none, msg: shortcutsMsg({ reason: st.reason }) };
  if (typeof writeShortcutLink !== 'function') return { ok: false, reason: 'missing-deps', created: none, msg: shortcutsMsg({}) };
  const created = { desktop: false, startMenu: false };
  const errors = {};
  for (const k of ['desktop', 'startMenu']) {
    const lnk = st.where[k];
    if (!lnk) { errors[k] = 'pasta não encontrada'; continue; }
    try {
      await fsp.mkdir(path.dirname(lnk), { recursive: true });
      // 'create' sobrescreve um atalho antigo (um que apontava para o electron.exe do código, por exemplo)
      const ok = writeShortcutLink(lnk, 'create', { target: st.target, cwd: path.dirname(st.target), description, icon: st.target, iconIndex: 0 });
      created[k] = ok !== false;
      if (!created[k]) errors[k] = 'o Windows recusou o atalho';
    } catch (e) {
      errors[k] = e.message;
      log('[fork:shortcut] create failed:', k, e.message);
    }
  }
  const ok = created.desktop || created.startMenu;
  if (Object.keys(errors).length) log('[fork:shortcut] shortcuts:', JSON.stringify({ created, errors }));
  return { ok, reason: ok ? '' : 'failed', created, errors, msg: shortcutsMsg({ ok, created }) };
}

// o texto que as Configurações mostram depois do botão (o mesmo nos dois modos)
function shortcutsMsg({ ok = false, created = {}, reason = '' } = {}) {
  if (reason === 'dev') return t('Disponível no app instalado. Pelo código o atalho abriria o Electron.');
  if (ok && created.desktop && created.startMenu) return t('Atalhos criados na Área de Trabalho e no Menu Iniciar.');
  if (ok && created.desktop) return t('Atalho criado na Área de Trabalho. O do Menu Iniciar não deu certo.');
  if (ok && created.startMenu) return t('Atalho criado no Menu Iniciar. O da Área de Trabalho não deu certo.');
  return t('Não deu para criar os atalhos. Veja o log do app.');
}

module.exports = { ensureDesktopShortcut, resolveTargetExe, shortcutsState, createShortcuts, startMenuDir };
