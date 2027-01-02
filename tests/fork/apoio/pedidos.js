'use strict';
// Carrega o main/fork/index.js de verdade e registra os pedidos da tela com cada módulo trocado por um gravador: dá para
// ver o que cada pedido chama e com que dados, sem Electron, sem disco e sem tocar no Windows.
const Module = require('node:module');
const fs = require('node:fs');
const path = require('node:path');

const ARQUIVO = path.join(__dirname, '..', '..', '..', 'main', 'fork', 'index.js');
// módulos que o index importa pronto (os outros nascem de um createX e moram numa variável)
const IMPORTADOS = { './activity': 'activity', './playnite-import': 'playnite', './platform-meta': 'platformMeta', './news': 'news', './savevault': 'saveVault', './emu-hotkeys': 'emuHotkeys', './hub-sync': 'hubSyncMod', './desktop-shortcut': 'desktopShortcut', './game-folder': 'gameFolder', './steam-friends': 'steamFriendsMod', './companion-apps': 'companionApps' };
const VARIAVEIS = ['appUsage', 'fanGames', 'files', 'webApps', 'webGames', 'windowsDisplay', 'ollamaAi', 'achievements', 'achievementToast', 'ally', 'bootCoord', 'captures', 'collections', 'companionInstaller', 'consoleBoot', 'diagnostics', 'discordHub', 'emuDownload', 'exeIcons', 'gameManuals', 'gameNotes', 'guide', 'hubSync', 'imageSearch', 'libChecks', 'libScan', 'localCheck', 'localLib', 'localWatch', 'lojasContas', 'mods', 'musicHub', 'newsReader', 'notifications', 'onboarding', 'perfOverlay', 'profiles', 'quiex', 'quiver', 'raContas', 'raListas', 'recomp', 'recompManual', 'recompUpdater', 'repackHub', 'steamDownloads', 'steamFriends', 'steamUninstall', 'store', 'updater', 'videoRecorder', 'volumeOsd'];
const FABRICAS = ['cloudStorage', 'modsCloud', 'modsImport'];

// o que um módulo devolve quando a tabela não diz outra coisa: serve para quem usa na hora e para quem espera promessa
const resposta = v => (v && typeof v === 'object' && !Array.isArray(v)
  ? Object.defineProperties({ ...v }, { then: { value: (a, b) => Promise.resolve(v).then(a, b) }, catch: { value: () => Promise.resolve(v) } }) : v);
const limpo = v => (v === undefined ? null : JSON.parse(JSON.stringify(v, (k, x) => (typeof x === 'function' ? '[função]' : x === undefined ? null : x))));

// respostas: { 'captures.getConfig': valor }; '[módulo]' é um módulo dentro do outro e '[roda]' executa a função recebida.
// O resto devolve { ok: true, de: 'modulo.funcao' }.
function montar(respostas = {}) {
  const chamadas = [], canais = new Map();
  const gravador = (nome, real = {}) => new Proxy({}, {
    get(_, k) {
      if (typeof k !== 'string' || k === 'then' || k === 'toJSON') return undefined;
      const inteiro = `${nome}.${k}`;
      if (respostas[inteiro] === '[módulo]') return gravador(inteiro);
      if (real[k] !== undefined && typeof real[k] !== 'function') return real[k];
      return (...args) => {
        chamadas.push([inteiro, ...args.map(limpo)]);
        const r = respostas[inteiro];
        return r === undefined ? resposta({ ok: true, de: inteiro }) : r === '[roda]' ? args[0]() : resposta(r);
      };
    }, has: () => true
  });
  const m = new Module(ARQUIVO, null);
  m.filename = ARQUIVO; m.paths = Module._nodeModulePaths(path.dirname(ARQUIVO));
  const pedir = Module.prototype.require;
  m.require = id => (IMPORTADOS[id] ? gravador(IMPORTADOS[id]) : id === 'electron' ? gravador('electron') : pedir.call(m, id));
  m._compile(fs.readFileSync(ARQUIVO, 'utf8') + '\n;module.exports.__por = (nome, valor) => eval(nome + " = valor"); module.exports.__registrar = registerIpc;', ARQUIVO);
  const janela = Object.assign(Object.create(gravador('janela')), { isDestroyed: () => false, isMinimized: () => false, isMaximized: () => false, isFullScreen: () => false, webContents: gravador('tela'), toJSON: () => '[janela]' });
  const deps = gravador('deps');
  const fixos = {
    handle: (canal, fn) => { if (canais.has(canal)) throw new Error('pedido registrado duas vezes: ' + canal); canais.set(canal, fn); },
    shell: gravador('shell'), pcgames: gravador('pcgames'), homemenu: gravador('homemenu'), padwatch: gravador('padwatch'), app: Object.assign(Object.create(gravador('app')), { isPackaged: false }),
    getWin: () => janela, log: () => {}, fileUrl: f => 'bsfile:' + f, getCfg: () => ({ ui: {}, systems: {}, steam: {} }), isGameRunning: () => false
  };
  m.exports.__por('deps', new Proxy(fixos, { get: (o, k) => (k in o ? o[k] : deps[k]) }));
  const falta = [];
  for (const v of VARIAVEIS) { try { m.exports.__por(v, gravador(v)); } catch (e) { falta.push(`${v}: ${e.message}`); } }
  for (const f of FABRICAS) { const g = gravador(f); try { m.exports.__por(f, () => g); } catch (e) { falta.push(`${f}: ${e.message}`); } }
  m.exports.__registrar();
  chamadas.length = 0;
  return { canais, chamadas, falta, responder: r => { respostas = r; },
    async pedir(canal, ...args) { chamadas.length = 0; const volta = await canais.get(canal)(...args); return { volta: limpo(volta), chamou: chamadas.slice() }; } };
}

module.exports = { montar, limpo };
