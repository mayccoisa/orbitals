'use strict';
// O mesmo que pedidos.js, para o main.js: o arquivo de verdade roda com o Electron, o disco, os programas e os módulos
// trocados por gravadores. Nenhuma janela abre, nada é lido nem gravado no PC, e os timers não disparam.
const Module = require('node:module');
const fs = require('node:fs');
const path = require('node:path');
const { limpo: cru } = require('./pedidos');

const ARQUIVO = path.join(__dirname, '..', '..', '..', 'main.js');
const FLUXO = path.join(path.dirname(ARQUIVO), 'main', 'updateflow.js');
const RAIZ = 'C:\\faz-de-conta';
const real = require('../../../main/config');
// uma configuração de verdade, com um console montado: sem isso quase todo pedido de jogo para na primeira recusa
const CFG = () => {
  const c = real.defaults();
  c.ui.language = 'pt';
  c.systems.snes = { ...c.systems.snes, emulator: 'C:\\emu\\RetroArch\\retroarch.exe', romDirs: ['C:\\roms\\snes'] };
  c.apps.stremio = { ...c.apps.stremio, path: 'C:\\apps\\stremio.exe', enabled: true };
  return c;
};
// pastas do Windows inventadas: a tabela não pode depender de quem roda o teste, nem guardar o nome da pessoa
Object.assign(process.env, { USERPROFILE: 'C:\\Users\\pessoa', APPDATA: 'C:\\Users\\pessoa\\AppData\\Roaming', LOCALAPPDATA: 'C:\\Users\\pessoa\\AppData\\Local', TEMP: 'C:\\Temp', TMP: 'C:\\Temp', TZ: 'UTC' });
// { promessa: x } para quem responde uma lista ou um texto que o main.js espera como promessa
const resposta = v => (v && typeof v === 'object' && 'promessa' in v ? Promise.resolve(v.promessa) : v && typeof v === 'object' && !Array.isArray(v)
  ? Object.defineProperties({ ...v }, { then: { value: (a, b) => Promise.resolve(v).then(a, b) }, catch: { value: () => Promise.resolve(v) } }) : v);

// Para a tabela caber e valer em qualquer PC: a configuração vira só o que mudou, o console vira o nome dele, texto
// comprido é cortado, e a pasta do projeto e o número do processo saem
const APP = path.dirname(ARQUIVO), PADRAO = CFG();
const mudou = (novo, base) => Object.fromEntries(Object.entries(novo).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(base && base[k])).map(([k, v]) => [k, v && typeof v === 'object' && !Array.isArray(v) && base && base[k] && typeof base[k] === 'object' ? mudou(v, base[k]) : v]));
const curto = v => {
  if (typeof v === 'string') { const s = v.split(APP).join('<APP>').replace(/\.\d+-\d+\.tmp$/, '.<n>.tmp').replace(/-\d+\.txt$/, '-<n>.txt'); return s.length > 160 ? s.slice(0, 28) + '… (cortado)' : s; }
  if (Array.isArray(v)) return v.map(curto);
  if (!v || typeof v !== 'object') return v;
  if (v.systems && v.ui && 'setupDone' in v) return { '[configuração]': curto(mudou(v, PADRAO)) };
  if (v.id && v.emulatorName) return `[console ${v.id}]`;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'env' ? '[ambiente]' : curto(x)])); // as variáveis deste PC nunca entram na tabela
};
const limpo = v => curto(cru(v));

function montar(respostas = {}) {
  const chamadas = [], inteiras = [], canais = new Map();
  let calado = true;
  const gravador = (nome, fixo = {}) => new Proxy(function () {}, {
    get(_, k) {
      if (k in fixo) return fixo[k];
      if (typeof k !== 'string' || k === 'then' || k === 'toJSON') return undefined;
      if (k === 'prototype') return {};
      const inteiro = `${nome}.${k}`;
      if (respostas[inteiro] === '[módulo]') return gravador(inteiro);
      return (...args) => {
        if (!calado) { chamadas.push([inteiro, ...args.map(limpo)]); inteiras.push([inteiro, ...args.map(cru)]); }
        if (/^processo\.exec/.test(inteiro) && typeof args.at(-1) === 'function') args.at(-1)(null, '', ''); // o programa "terminou"
        return inteiro in respostas ? resposta(respostas[inteiro]) : resposta({ ok: true, de: inteiro });
      };
    }, has: () => true, construct: () => gravador(nome + '#')
  });
  const nada = () => {};
  const guardar = (c, f) => { if (canais.has(c)) throw new Error('pedido registrado duas vezes: ' + c); canais.set(c, f); };
  const janela = gravador('janela', { isDestroyed: () => false, isMinimized: () => false, isMaximized: () => false, isFullScreen: () => false, isFocused: () => true, isVisible: () => true, getBounds: () => ({ x: 0, y: 0, width: 1280, height: 720 }),
    webContents: gravador('tela', { isDestroyed: () => false, getZoomFactor: () => 1 }), contentView: gravador('janela.contentView'), toJSON: () => '[janela]' });
  const app = gravador('app', { whenReady: () => new Promise(nada), requestSingleInstanceLock: () => false, isPackaged: false, getPath: n => `${RAIZ}\\${n}`, getAppPath: () => RAIZ, getVersion: () => '1.0.0', on: nada, commandLine: gravador('app.commandLine') });
  const electron = { app, ipcMain: { handle: (c, f) => guardar(c, (...a) => f({ sender: janela.webContents }, ...a)), on: (c, f) => guardar(c, (...a) => { const e = { sender: janela.webContents }; const v = f(e, ...a); return 'returnValue' in e ? e.returnValue : v; }), removeListener: c => canais.delete(c) } };
  for (const k of ['protocol', 'BrowserWindow', 'WebContentsView', 'shell', 'dialog', 'session', 'nativeImage', 'screen', 'net', 'safeStorage', 'globalShortcut', 'crashReporter', 'clipboard', 'powerMonitor']) electron[k] = gravador(k);
  const disco = gravador('fs', { existsSync: () => false, readFileSync: () => { throw Object.assign(new Error('não existe'), { code: 'ENOENT' }); }, readdirSync: () => [], appendFileSync: nada, mkdirSync: nada, statSync: () => { throw Object.assign(new Error('não existe'), { code: 'ENOENT' }); }, promises: gravador('fs.promises', { stat: async () => ({ isFile: () => true, isDirectory: () => false, size: 10, mtimeMs: 1 }), readFile: async f => { if (respostas.arquivos && f in respostas.arquivos) return respostas.arquivos[f]; throw Object.assign(new Error('não existe'), { code: 'ENOENT' }); }, readdir: async () => [] }), constants: fs.constants });
  // a atualização também é o arquivo de verdade; só quem baixa, troca e copia é de mentira
  const carregarFluxo = () => {
    const f = new Module(FLUXO, null);
    f.filename = FLUXO; f.paths = Module._nodeModulePaths(path.dirname(FLUXO));
    f.require = id => (/^\.\//.test(id) ? gravador(path.basename(id)) : /^(node:)?fs$/.test(id) ? disco : Module.prototype.require.call(f, id));
    f._compile(fs.readFileSync(FLUXO, 'utf8'), FLUXO);
    return f.exports;
  };
  const m = new Module(ARQUIVO, null), pedir = Module.prototype.require;
  m.filename = ARQUIVO; m.paths = Module._nodeModulePaths(path.dirname(ARQUIVO));
  const igdb = gravador('igdb'), arcade = { SYSTEMS: new Set(['arcade', 'neogeo']) };
  // o main.js copia as funções do igdb para um objeto dele: precisam existir de fato
  const igdbInteiro = { init: igdb.init, client: () => gravador('igdb.cliente', { ready: () => true }), lookupInfo: igdb.lookupInfo, merge: (s, g, info) => info, put: igdb.put };
  const fixos = { fork: { raDaConfig: c => c }, arcadenames: arcade, i18n: { t: (s, v) => String(s && s.other || s).replace(/\{(\w+)\}/g, (_, k) => (v && k in v ? v[k] : `{${k}}`)) }, linux: { isLinux: false }, paths: { appRoot: () => RAIZ, expand: s => String(s || ''), isFile: s => !!s, ...(respostas.inDir ? { inDir: respostas.inDir } : {}) }, config: { load: CFG, normalize: real.normalize, defaults: real.defaults, sanitize: real.sanitize } };
  m.require = id => {
    if (id === 'electron') return electron;
    if (/^(node:)?fs(\/promises)?$/.test(id)) return /promises/.test(id) ? disco.promises : disco;
    if (/^(node:)?child_process$/.test(id)) return gravador('processo');
    if (id === './main/updateflow') return carregarFluxo();
    if (id === './main/systems') return pedir.call(m, id);
    if (id === './main/igdb') return igdbInteiro;
    if (/^\.\//.test(id)) return gravador(path.basename(id), fixos[path.basename(id)]);
    return pedir.call(m, id);
  };
  const aoSair = process.on; process.on = () => process; // os ganchos de erro do app não podem ficar no processo do teste
  try {
    const topo = 'const setTimeout = () => ({ unref() {}, ref() {} }), setInterval = setTimeout, Date = class extends globalThis.Date { constructor(...a) { super(...(a.length ? a : [1.8e12])); } static now() { return 1.8e12; } };';
    m._compile(topo + fs.readFileSync(ARQUIVO, 'utf8') + '\n;module.exports.__faz = s => eval(s); module.exports.__por = (nome, valor) => eval(nome + " = valor");', ARQUIVO);
  } finally { process.on = aoSair; }
  calado = false;
  return { canais, chamadas, inteiras, responder: r => { respostas = r; },
    // cada pedido começa com a configuração limpa: a ordem em que rodam não muda o resultado
    janela, faz: s => m.exports.__faz(s),
    async pedir(canal, ...args) {
      const cfg = CFG(), { systems = {}, ...resto } = structuredClone(respostas.cfg || {}); Object.assign(cfg, resto);
      for (const [s, v] of Object.entries(systems)) Object.assign(cfg.systems[s], v);
      m.exports.__por('cfg', cfg); m.exports.__por('win', janela); m.exports.__faz('history = null; histOpen = null');
      chamadas.length = 0; inteiras.length = 0;
      const volta = await canais.get(canal)(...args);
      return { volta: limpo(volta), chamou: chamadas.slice() };
    } };
}

module.exports = { montar };
