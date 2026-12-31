'use strict';
// [FORK] Página no motor do Edge (WebView2): Netflix e afins, que exigem a proteção de vídeo que o motor do Orbitals não
// tem, e o Navegador (docs/APPS-CONSOLE-PLAN.md, fatias 4 e 5). O programa auxiliar (web-edge.cs) é compilado uma vez no
// PC e abre uma janela presa à do Orbitals; aqui ficam a conversa com ele e os mesmos comandos do web-page.js.
const { execFile, spawn } = require('child_process');
const crypto = require('crypto');
const fsp = require('fs').promises;
const path = require('path');
const nav = require('./web-nav');

const SOURCE = path.join(__dirname, 'web-edge.cs');
const VENDOR = path.join(__dirname, 'vendor', 'webview2');
const DLLS = ['Microsoft.Web.WebView2.Core.dll', 'WebView2Loader.dll'];
const START_MS = 25000, REPLY_MS = 20000; // com o PC cheio (jogo, instalação) uma página boa passa de 8 s; B e View saem na hora mesmo assim

const run = (exe, args, opts) => new Promise((ok, no) => execFile(exe, args, { windowsHide: true, timeout: 40000, ...opts }, (e, out) => (e ? no(new Error(String(out || e.message).slice(0, 300))) : ok())));

/** Prepara o auxiliar na pasta de dados: o que está dentro do app empacotado não pode ser executado de lá. */
async function build(binDir, { exec = run } = {}) {
  const files = await Promise.all([SOURCE, ...DLLS.map(n => path.join(VENDOR, n))].map(f => fsp.readFile(f)));
  const hash = crypto.createHash('sha256');
  for (const f of files) hash.update(f);
  const name = 'web-edge-' + hash.digest('hex').slice(0, 12), dir = path.join(binDir, name), exe = path.join(dir, 'web-edge.exe');
  if (await fsp.access(exe).then(() => true, () => false)) return exe;
  const csc = path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
  await fsp.access(csc);
  await fsp.mkdir(dir, { recursive: true });
  for (const n of await fsp.readdir(binDir)) if (/^web-edge-[0-9a-f]{12}$/.test(n) && n !== name) await fsp.rm(path.join(binDir, n), { recursive: true, force: true }).catch(() => { /* versão velha ainda aberta: sai na próxima */ });
  await Promise.all(DLLS.map((n, i) => fsp.writeFile(path.join(dir, n), files[i + 1])));
  const cs = path.join(dir, 'web-edge.cs'), fresh = path.join(dir, 'novo.exe');
  await fsp.writeFile(cs, '\ufeff' + files[0].toString('utf8').replace(/^\ufeff/, ''), 'utf8');
  await exec(csc, ['/nologo', '/target:winexe', '/platform:x64', '/optimize+', `/out:${fresh}`, `/r:${path.join(dir, DLLS[0])}`, '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', cs]);
  await fsp.rename(fresh, exe);
  await fsp.rm(cs, { force: true });
  return exe;
}

/**
 * Fábrica das páginas do Edge. Uma janela auxiliar por página aberta; a que fecha com download andando fica escondida
 * até ele acabar.
 */
function createEdge({ binDir, userDir, lang = () => 'pt', onDownload = () => {}, log = () => {}, prepare = () => build(binDir), open = (exe, args) => spawn(exe, args, { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }) }) {
  let ready = null;
  const procs = new Set();
  const exe = () => { if (!ready) ready = prepare().catch(e => { ready = null; throw e; }); return ready; };

  /** on: { load, fail(código), gone, tap, closed, nav, ask }. */
  function page({ id, app, win, on, desktop = false }) {
    let p = null, dead = false, closing = false, loading = false, focused = false, seq = 0, world = null, downloads = 0;
    let started = null, asking = ''; // asking: pergunta da página (confirmar) na tela; até a resposta ela fica parada de propósito
    const now = { back: false, forward: false, url: '', title: '' };
    const waiting = new Map();
    const say = (...a) => { if (p && !dead && p.stdin.writable) p.stdin.write(a.join('\t') + '\n'); };

    function gone() {
      if (dead) return;
      dead = true;
      procs.delete(p);
      for (const w of waiting.values()) w.no(new Error('a página fechou'));
      waiting.clear();
      if (started) started.no(new Error('o auxiliar fechou'));
      if (!closing) on.gone();
    }
    function ask(...cmd) { // [comando, ...resto]: o número do pedido entra logo depois do comando
      return new Promise((ok, no) => {
        if (!p || dead) { no(new Error('a página fechou')); return; }
        const n = String(++seq);
        let t = null;
        const late = () => { if (asking) { t = setTimeout(late, REPLY_MS); return; } waiting.delete(n); no(new Error('a página não respondeu')); if (cmd[0] === 'cdp') { log('[fork:web]', id, 'travou'); kill(); } };
        t = setTimeout(late, cmd[0] === 'cdp' ? REPLY_MS : REPLY_MS * 2);
        const done = f => v => { clearTimeout(t); f(v); };
        waiting.set(n, { ok: done(ok), no: done(no) });
        say(cmd[0], n, ...cmd.slice(1));
      });
    }
    const kill = () => { try { if (p) p.kill(); } catch (e) { log('[fork:web] encerrar', e.message); } };
    const cdp = (method, params) => ask('cdp', method, JSON.stringify(params || {}));

    function line(l) {
      const [what, ...a] = l.split('\t');
      if (what === 'r' || what === 'x') {
        const w = waiting.get(a[0]);
        waiting.delete(a[0]);
        if (!w) return;
        if (what === 'x') { w.no(new Error(a[1] || 'recusado')); return; }
        try { w.ok(JSON.parse(a[1] || '{}')); } catch (e) { w.no(e); }
        return;
      }
      if (what === 'baixando') { downloads++; return; }
      if (what === 'baixou') { downloads = Math.max(0, downloads - 1); onDownload({ ok: a[0] === '1', name: a[1] || '' }); return; }
      if (what === 'pronta') { if (started) started.ok(); return; }
      if (what === 'erro') { const e = new Error(a[0]); e.code = a[0]; if (started) started.no(e); return; }
      if (what === 'aviso') { log('[fork:web]', id, 'aviso', a[0]); return; }
      if (closing) return;
      if (what === 'indo') { loading = true; world = null; }
      else if (what === 'barrado') { loading = false; log('[fork:web]', id, 'endereço barrado'); }
      else if (what === 'pagina' || what === 'historico') {
        Object.assign(now, { back: a[0] === '1', forward: a[1] === '1', url: a[2] || '', title: a[3] || '' });
        if (what === 'pagina') { loading = false; focusCss(); on.load(); }
        on.nav({ url: now.url, title: now.title });
      } else if (what === 'falhou') { loading = false; if (!/^(OperationCanceled|ConnectionAborted)$/.test(a[0])) on.fail(a[0]); }
      else if (what === 'foco') { focused = true; on.tap(); }
      else if (what === 'pergunta') { if (a[1] === 'baixar') loading = false; else asking = a[0]; on.ask({ n: a[0], kind: a[1], text: a[2] || '', from: a[3] || '', bytes: Number(a[4]) || 0 }); } // um download começa como troca de página, mas a página continua a mesma
      else if (what === 'fechou') on.closed();
      else if (what === 'caiu') { log('[fork:web]', id, 'caiu:', a[0] || ''); kill(); }
    }

    // Mundo isolado, como no motor do Orbitals: a página não vê as funções. Ele acaba a cada página nova.
    async function evaluate(expression) {
      for (let again = false; ; again = true) {
        if (!world) {
          const { frameTree } = await cdp('Page.getFrameTree');
          world = (await cdp('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: 'orbitals' })).executionContextId;
        }
        try {
          const r = await cdp('Runtime.evaluate', { expression, contextId: world, userGesture: true, returnByValue: true });
          if (r.exceptionDetails) throw new Error('função falhou na página');
          return r.result.value;
        } catch (e) {
          world = null;
          if (again || dead) throw e;
        }
      }
    }
    const focusCss = () => evaluate(nav.call(nav.pageCss, nav.FOCUS_CSS)).then(() => evaluate(nav.call(nav.pageKeep))).catch(e => log('[fork:web] css', e.message));

    return {
      async start() {
        const file = await exe();
        if (closing) return;
        const h = win.getNativeWindowHandle();
        const args = [String(h.length >= 8 ? h.readBigUInt64LE() : h.readUInt32LE()), userDir, id, lang() === 'en' ? 'en-US' : 'pt-BR', (app.hosts || ['*']).join(',')];
        if (desktop) args.push('desktop');
        p = open(file, args);
        procs.add(p);
        let rest = '';
        p.stdout.setEncoding('utf8');
        p.stdout.on('data', d => { const l = (rest + d).split('\n'); rest = l.pop(); for (const x of l) if (x) line(x); });
        p.stdin.on('error', e => log('[fork:web] comando não chegou:', e.message));
        p.on('error', e => { log('[fork:web] auxiliar:', e.message); gone(); });
        p.on('exit', (code, sig) => { if (!closing && !dead) log('[fork:web]', id, 'o auxiliar saiu:', code, sig || ''); gone(); });
        const t = setTimeout(() => { if (started) started.no(new Error('o auxiliar não respondeu')); kill(); }, START_MS);
        try { await new Promise((ok, no) => { started = { ok, no }; }); } finally { started = null; clearTimeout(t); }
      },
      load: async url => say('abre', url),
      alive: () => !dead && !closing,
      show: v => say('mostra', v ? 1 : 0),
      // só quando a página tomou o foco: pedir a frente sem ter faria a barra de tarefas piscar
      focusShell() { if (focused) { focused = false; say('devolve'); } },
      loading: () => loading,
      canBack: () => now.back,
      back: () => say('volta'),
      go: to => say(to === 'forward' ? 'avanca' : 'recarrega'),
      now: () => ({ ...now }),
      run: (fn, arg) => evaluate(nav.call(fn, arg)),
      cdp,
      insert: text => cdp('Input.insertText', { text }),
      async erase() { for (const type of ['rawKeyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46, nativeVirtualKeyCode: 46 }); },
      answer(n, yes) { if (n === asking) asking = ''; say('responde', n, yes ? 1 : 0); },
      clear: () => ask('limpa'),
      close() {
        if (closing) return;
        closing = true;
        if (started) started.no(new Error('fechada'));
        if (!p || dead) return;
        const busy = downloads > 0;
        say('sai');
        if (!busy) { const t = setTimeout(kill, 3000); if (t.unref) t.unref(); p.once('exit', () => clearTimeout(t)); }
      }
    };
  }

  return { page, dispose() { for (const p of procs) { try { p.stdin.end(); p.kill(); } catch (e) { log('[fork:web] encerrar', e.message); } } procs.clear(); } };
}

module.exports = { createEdge, build };
