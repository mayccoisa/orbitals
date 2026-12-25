// Modo quieto da suíte (`rodar.mjs --quieto`): para rodar com alguém jogando no mesmo PC. As janelas nascem fora da tela,
// sem poder receber foco; atalho global, leitura do controle e programa aberto pelo app ficam de fora. A tela do app
// desenha igual, porque o print e as teclas da suíte vão pelo protocolo do navegador, não pelo Windows.
const Module = require('module');
const os = require('os');
const path = require('path');
const FORA = -30000;
const nada = () => {};

function calar(w) {
  const mostrar = w.showInactive.bind(w), mover = w.setPosition.bind(w);
  w.show = w.showInactive = () => { mover(FORA, FORA); mostrar(); mover(FORA, FORA); };
  for (const m of ['focus', 'moveTop', 'setAlwaysOnTop', 'setFullScreen', 'setSimpleFullScreen', 'setKiosk', 'maximize', 'restore', 'center', 'setPosition', 'setFocusable', 'flashFrame', 'setSkipTaskbar']) w[m] = nada;
  const medir = w.setBounds.bind(w);
  w.setBounds = b => medir({ ...b, x: FORA, y: FORA });
  w.isFocused = () => /index\.html/.test(w.webContents.getURL()); // só a tela do app diz ter foco: Guia, avisos e barra de volume nunca
  return w;
}

// só roda programa de dentro da pasta temporária (os jogos e compiladores falsos da suíte)
const temp = path.resolve(os.tmpdir()).toLowerCase() + path.sep;
const lerVersao = (bin, op) => /powershell\.exe$/i.test(bin) && op && op.windowsHide && op.env && op.env.ORB_EXE && path.resolve(op.env.ORB_EXE).toLowerCase().startsWith(temp); // só lê a versão de um exe da suíte
// ícone de um programa: só lê o .exe e grava o PNG na pasta de dados temporária
const lerIcone = (bin, op) => /powershell\.exe$/i.test(bin) && op && op.windowsHide && op.env && op.env.BS_ICON_DST && path.resolve(op.env.BS_ICON_DST).toLowerCase().startsWith(temp);
// o print de tela só roda no caso que liga global.__e2ePrintReal, e só para dentro da pasta temporária (o caso apaga a imagem)
const printReal = (bin, op) => global.__e2ePrintReal === true && /powershell\.exe$/i.test(bin) && op && op.windowsHide && op.env && op.env.BX_SHOT_OUT && path.resolve(op.env.BX_SHOT_OUT).toLowerCase().startsWith(temp);
const daSuite = (bin, args) => [bin, ...(Array.isArray(args) ? args : [])].some(x => String(x).replace(/["^]/g, '').toLowerCase().includes(temp)) && !/powershell/i.test(bin);
// a janela de um jogo Web é outro processo do próprio app: abre, também escondida, quando os dados são os da suíte
const jogoWeb = args => Array.isArray(args) && args.some(a => /^--web-game=/.test(a)) && path.resolve(process.env.ORBITALS_DATA_DIR || '/').toLowerCase().startsWith(temp);
global.__quietoBarrados = [];
function calarProcessos(cp) {
  for (const m of ['spawn', 'execFile']) {
    const orig = cp[m];
    cp[m] = function (bin, args, ...resto) {
      if (jogoWeb(args)) return orig.call(cp, bin, ['-r', __filename, ...args], ...resto);
      if (daSuite(bin, args) || lerVersao(bin, resto[0]) || lerIcone(bin, resto[0]) || printReal(bin, resto[0])) return orig.call(cp, bin, args, ...resto);
      global.__quietoBarrados.push(path.basename(String(bin)));
      const cb = [args, ...resto].find(x => typeof x === 'function');
      const op = { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] };
      return cb ? orig.call(cp, 'cmd.exe', ['/c', 'exit', '1'], op, cb) : orig.call(cp, 'cmd.exe', ['/c', 'exit', '1'], op);
    };
  }
}
calarProcessos(require('child_process'));

const anterior = Module._load;
let electron = null;
Module._load = function (req) {
  const m = anterior.apply(this, arguments);
  if (req !== 'electron' || !m || !m.BrowserWindow) {
    if (/(^|[\\/])padwatch(\.js)?$/.test(req) && m && !m.__quieto) {
      for (const k of Object.keys(m)) if (typeof m[k] === 'function') m[k] = k === 'taskbar' ? async () => false : nada;
      m.__quieto = true;
    }
    return m;
  }
  if (electron) return electron;
  const BrowserWindow = new Proxy(m.BrowserWindow, {
    construct: (T, [o = {}]) => calar(new T({ ...o, show: false, focusable: false, skipTaskbar: true, fullscreen: false, alwaysOnTop: false, x: FORA, y: FORA, webPreferences: { ...o.webPreferences, backgroundThrottling: false } }))
  });
  const globalShortcut = { register: () => true, registerAll: nada, unregister: nada, unregisterAll: nada, isRegistered: () => false };
  m.app.focus = nada;
  electron = new Proxy(m, { get: (o, k) => (k === 'BrowserWindow' ? BrowserWindow : k === 'globalShortcut' ? globalShortcut : o[k]) });
  return electron;
};
