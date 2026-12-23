// Regra 11 (skill modos-de-interface): toda configuração do Desktop existe no Console e vice-versa.
// Console: cada linha declara `cfg: '<chave>'` (vira data-cfg no DOM). Desktop: lido pelos ids que ele já usa
// (sw('x'), data-dn-in="x", btn('x')) traduzidos por ALIAS; quando o Desktop ganhar data-cfg="<chave>", o
// teste lê o marcador direto. Chave que só existe num modo entra em EXCECOES com o motivo.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const R = p => fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'fork', p), 'utf8');
const consoleSrc = R('theme/console-settings.js') + R('theme/console-settings-native.js') + R('library/library-scan.js');
const desktopSrc = R('desktop/desktop-settings.js') + R('desktop/desktop-settings-native.js');

const ALIAS = {
  'local.tagDrive': 'local.tagDriveAsFeature', steamPath: 'steam.path', raTest: 'ra.test', raSave: 'ra.save', raEmu: 'ra.emulators',
  steamTest: 'steam.test', steamSave: 'steam.save', achImport: 'ach.import', steamLogin: 'steam.login', recompOpen: 'recomp.open', recompPick: 'recomp.launcher',
  recompAdd: 'recomp.dirs', capDest: 'captures.destinationFolder', openMemcard: 'memcard.open', openMusic: 'music.open'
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
