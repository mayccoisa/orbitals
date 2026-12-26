// Regra 11 (skill modos-de-interface): toda configuração do Desktop existe no Console e vice-versa.
// Console: cada linha declara `cfg: '<chave>'` (vira data-cfg no DOM). Desktop: lido pelos ids que ele já usa
// (sw('x'), data-dn-in="x", btn('x')) traduzidos por ALIAS; quando o Desktop ganhar data-cfg="<chave>", o
// teste lê o marcador direto. Chave que só existe num modo entra em EXCECOES com o motivo.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const R = p => fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'fork', p), 'utf8');
const consoleSrc = R('theme/console-settings.js') + R('theme/console-settings-rows.js') + R('theme/console-settings-native.js') + R('theme/console-settings-paginas.js') + R('library/library-scan.js') + R('util/emuladores.js');
const desktopSrc = R('desktop/desktop-settings.js') + R('desktop/desktop-settings-lang.js') + R('desktop/desktop-settings-native.js');

const ALIAS = {
  'local.tagDrive': 'local.tagDriveAsFeature', steamPath: 'steam.path', raTest: 'ra.test', raSave: 'ra.save', raPlaynite: 'ra.playnite', raEmu: 'ra.emulators',
  steamTest: 'steam.test', steamSave: 'steam.save', achImport: 'ach.import', recompOpen: 'recomp.open', recompPick: 'recomp.launcher',
  recompAdd: 'recomp.dirs', recompUpdAll: 'recomp.updateAll', 'recomp.': 'recomp.game', capDest: 'captures.destinationFolder', openMemcard: 'memcard.open', openMusic: 'music.open'
};
// Chaves de configuração que a régua cobre (o resto das linhas dos dois modos é navegação e fica fora).
const ESCOPO = /^(idioma$|app\.|lojas\.|steam\.|pc\.|ra\.|local\.tagDriveAsFeature|emuSetup\.|recomp\.|captures\.|ach\.import|systems\.|music\.)/;
const EXCECOES = {
  'ra.save': 'Desktop tem botão Salvar no formulário; no Console cada campo grava ao confirmar o teclado na tela',
  'steam.save': 'mesmo motivo de ra.save'
};

function consoleKeys() {
  return new Set([...consoleSrc.matchAll(/cfg: '([^']+)'/g)].map(m => m[1]).concat(
    [...consoleSrc.matchAll(/cfg: `pc\.\$\{k\}`/g)].length ? ['pc.epic', 'pc.gog', 'pc.xbox', 'pc.ubisoft', 'pc.ea'] : []));
}
function desktopKeys() {
  const ids = [
    ...desktopSrc.matchAll(/data-cfg="([^"$]+)"/g), ...desktopSrc.matchAll(/sw\('([^']+)'/g),
    ...desktopSrc.matchAll(/data-dn-in="([^"]+)"/g), ...desktopSrc.matchAll(/btn\('([^']+)'/g)
  ].map(m => ALIAS[m[1]] || m[1]);
  const set = new Set(ids);
  if (set.has('pc.')) { set.delete('pc.'); ['epic', 'gog', 'xbox', 'ubisoft', 'ea'].forEach(k => set.add(`pc.${k}`)); }
  if (set.has('ra.user') && /data-dn-rom/.test(desktopSrc)) set.add('systems.romDirs');
  if (/data-dn-emu/.test(desktopSrc)) set.add('systems.emulator');
  if (/Adicionar console/.test(desktopSrc)) set.add('systems.add');
  if (set.has('steam.key')) set.add('steam.id');
  return set;
}

test('paridade: chave de configuração do Desktop existe no Console e vice-versa', () => {
  const c = [...consoleKeys()].filter(k => ESCOPO.test(k));
  const d = [...desktopKeys()].filter(k => ESCOPO.test(k));
  const soDesktop = d.filter(k => !c.includes(k) && !EXCECOES[k]);
  const soConsole = c.filter(k => !d.includes(k) && !EXCECOES[k]);
  assert.deepStrictEqual({ soDesktop, soConsole }, { soDesktop: [], soConsole: [] });
});

const ROWS = require('../../renderer/fork/theme/console-settings-rows.js');
const NAT = require('../../renderer/fork/theme/console-settings-native.js');
const linhas = (cat, snap = {}) => {
  globalThis.BS_FORK_BRIDGE = { getConfig: () => ({ ui: {}, systems: { snes: { enabled: true, romDirs: ['C:/roms/snes'] } } }), getShelves: () => [] };
  try { return ROWS.rows(cat, { ui: {}, snap, nat: NAT, spec: () => ({ opts: [['a', 'A']], cur: 'a', def: 'a' }), optLabel: o => o[0][1] }); } finally { delete globalThis.BS_FORK_BRIDGE; }
};

test('paridade: o Console tem as mesmas categorias do Desktop, com os mesmos nomes e na mesma ordem (dono, 23/12/2026)', () => {
  const bloco = R('desktop/desktop-settings.js').match(/const SECTIONS = \[[\s\S]*?\n  \];/)[0];
  const desk = [...bloco.matchAll(/id: '([^']+)', label: t\('([^']+)'\)/g)].map(m => [m[1], m[2]]);
  assert.ok(desk.length >= 11, 'leu as categorias do Desktop');
  assert.deepStrictEqual(ROWS.SECTIONS.map(s => [s.id, s.name]), desk);
});

test('paridade: cada opção do Desktop está na mesma categoria do Console', () => {
  // [opção no Desktop, id da linha no Console]; opção nova no Desktop entra aqui e em console-settings-rows.js
  const MAPA = {
    general: ['language', 'closeAction', 'startMode', 'switchToDesktop', 'consoleBoot', 'redoOnboarding', 'openTour', 'openChecklist', 'openAdvanced'],
    library: ['openConsoles', 'sw:steam.enabled', 'steamPath', 'sw:steam.hideTools', 'sw:pc.epic', 'sw:pc.gog', 'sw:pc.xbox', 'sw:pc.ubisoft', 'sw:pc.ea', 'localAdd', 'localScan', 'localExe', 'sw:local.tagDriveAsFeature', 'openLocalScan', 'openLibLogs', 'recompOpen', 'recompPick', 'recompUpdAll', 'recompAdd', 'toggleLib3d', 'toggleRepackTab'],
    achievements: ['sw:ra.enabled', 'txt:ra.user', 'txt:ra.key', 'raTest', 'txt:steam.id', 'txt:steam.key', 'steamTest', 'achImport', 'raEmu', 'ach:toastEnabled', 'achStyle', 'achPosition', 'ach:toastSound', 'achPreview', 'ach:screenshotOnAchievement', 'openAchNotify', 'ach:friendsOnline', 'ach:friendsPlaying', 'ach:friendsFavoritesOnly'],
    profiles: ['switchAccount', 'autoLoginProfile', 'openHubCloud', 'cloudSyncNow', 'toggleDiscord', 'openMusic'],
    appearance: ['switchToDesktop', 'openShelf3d', 'ringColor', 'padButtons', 'toggleReducedMotion', 'toggleLuckyTheme', 'luckyThemeSession', 'toggleSound'],
    pad: ['padButtons', 'padConfirm', 'padScroll', 'padRumble', 'configGuideBtn', 'toggleR3Guide', 'padHomeMenu', 'padQuitCombo', 'toggleBoost', 'sw:emuSetup.auto', 'openEmuHotkeys'],
    ingame: ['testGuide'],
    saves: ['openMemCard', 'capDest', 'toggleCapOrganize'],
    updates: ['checkUpdateNow', 'checkOnStartup', 'nightling', 'createShortcuts', 'steamDlRefresh', 'steamDlOpen'],
    changelog: ['checkUpdateNow'],
    about: ['checkUpdateNow']
  };
  assert.deepStrictEqual(Object.keys(MAPA), ROWS.SECTIONS.map(s => s.id));
  for (const [cat, ids] of Object.entries(MAPA)) {
    const rows = linhas(cat), tem = rows.map(r => r.id);
    assert.deepStrictEqual(ids.filter(id => !tem.includes(id)), [], `faltam em ${cat}`);
    assert.strictEqual(new Set(tem).size, tem.length, `linha repetida em ${cat}`);
    assert.ok(rows[0].section, `${cat} começa com o nome da seção`);
    assert.deepStrictEqual(rows.filter(r => !r.title || (r.type === 'action' && !r.btn) || (r.type === 'select' && !r.val)).map(r => r.id), [], `linha incompleta em ${cat}`);
  }
});

test('Console: nomes antigos de categoria abrem a categoria de hoje, e nome desconhecido não é aceito', () => {
  const abre = id => (ROWS.SECTIONS[ROWS.indexOf(id)] || {}).id;
  assert.deepStrictEqual(['system', 'cloud', 'display', 'sound', 'library', 'pad', 'saves', 'folders', 'accounts'].map(abre), ['general', 'profiles', 'appearance', 'appearance', 'library', 'pad', 'saves', 'library', 'profiles']);
  assert.strictEqual(ROWS.indexOf('nada'), -1);
});

test('Console: o registro lista as versões, marca a instalada e mostra mais aos poucos', () => {
  const entries = Array.from({ length: 14 }, (_, i) => ({ version: `1.${40 - i}.0`, date: '2026-12-05' }));
  const snap = { updater: { currentVersion: '1.39.0' }, changelog: { entries } };
  const r = linhas('changelog', snap);
  const rel = r.filter(x => x.id.startsWith('rel:'));
  assert.strictEqual(rel.length, 10);
  assert.strictEqual(rel[0].val, 'Última versão · 05/12/2026');
  assert.strictEqual(rel[1].val, 'Instalado · 05/12/2026');
  assert.strictEqual(r[r.length - 1].id, 'relMais');
  assert.ok(!linhas('changelog', { ...snap, changelogLimit: 22 }).some(x => x.id === 'relMais'));
});

test('paridade: nenhum dos dois modos usa API inexistente no preload', () => {
  const preload = fs.readFileSync(path.join(__dirname, '..', '..', 'preload.js'), 'utf8');
  for (const fn of ['capturesGetConfig', 'capturesSaveConfig', 'consoleBootSaveConfig', 'consoleBootState']) assert.ok(preload.includes(fn + ':'), fn);
  const velhas = /capturesConfig(Get|Set)|consoleBootToggle|consoleBootUpdate/;
  assert.ok(!velhas.test(consoleSrc), 'Console');
  assert.ok(!velhas.test(desktopSrc), 'Desktop');
  // Console Boot: o estado ligado mora em config.shellBootEnabled, não em .enabled
  assert.ok(!/cb\.enabled\b/.test(desktopSrc), 'Desktop lê cb.enabled');
});

test('paridade: chave mascarada nunca volta para a tela do Console', () => {
  const nat = require('../../renderer/fork/theme/console-settings-native.js');
  assert.ok(nat && typeof nat.rows === 'function');
  globalThis.BS_FORK_BRIDGE = { getConfig: () => ({ ra: { user: 'fulano', key: 'SEGREDO123' }, systems: {} }) };
  const rows = nat.rows('ach');
  assert.ok(!JSON.stringify(rows).includes('SEGREDO123'));
  delete globalThis.BS_FORK_BRIDGE;
});

test('conta da Steam: os dois modos leem a resposta do setConfig e abrem com estado forçado, não o retrato antigo', () => {
  for (const [nome, src] of [['Console', R('theme/console-settings-native.js')], ['Desktop', R('desktop/desktop-settings-native.js')]]) {
    assert.match(src, /const saved = await f\.steamDownloadsSetConfig\(/, `${nome}: usa o retorno do steamDownloadsSetConfig`);
    assert.match(src, /config: saved/, `${nome}: põe a conta gravada no estado da tela`);
  }
  assert.match(R('theme/console-settings-native.js'), /steamDownloadsState\(\{ force: true \}\)/);
  assert.match(R('desktop/desktop-settings.js'), /steamDownloadsState\(\{ force: true \}\)/);
});

test('Console: painel de Configurações não empilha duas vezes e o teclado na tela recebe as variáveis do console-osk', () => {
  assert.match(R('theme/console-settings.js'), /if \(openPanel && openPanel\.isConnected\) return openPanel;/);
  const css = R('theme/console-settings.css');
  for (const v of ['--fku', '--fkc-ink', '--fkc-ink-2', '--fkc-sel-bg', '--fkc-sel-ink']) assert.ok(new RegExp(`\.fkcs-osk \{[^}]*${v}:`).test(css), `.fkcs-osk define ${v}`);
});

test('paridade: emulador vem antes da pasta de jogos nos dois modos', () => {
  const nat = require('../../renderer/fork/theme/console-settings-native.js');
  globalThis.BS_FORK_BRIDGE = { getConfig: () => ({ systems: { snes: { enabled: true, romDirs: ['C:/roms/snes'] } } }), getShelves: () => [] };
  const libIds = nat.rows('library').map(r => r.id);
  const sysIds = nat.rows('sys:snes').map(r => r.id);
  delete globalThis.BS_FORK_BRIDGE;
  assert.ok(libIds.includes('sys:snes'), 'library agrupa cada console em 1 linha navegável');
  assert.ok(sysIds.indexOf('emu:snes') > -1 && sysIds.indexOf('emu:snes') < sysIds.indexOf('rom:snes'), sysIds.join(','));
  assert.ok(sysIds.includes('scan:snes'), 'subtela do console oferece atualizar/varrer pasta');
  const d = R('desktop/desktop-settings-native.js');
  assert.ok(d.indexOf('class="fkdn-emu"') < d.indexOf('class="fkdn-path"'), 'Desktop: coluna do emulador antes da pasta');
  assert.ok(/Agora escolha a pasta de jogos/.test(d) && /Agora escolha a pasta de jogos/.test(R('theme/console-settings-native.js')), 'os dois pedem a pasta depois do emulador');
});
