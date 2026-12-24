'use strict';
// [FORK] O Stremio da web toca pelo servidor local do Stremio instalado (porta 11470). Se ele não estiver no ar, o
// Orbitals liga o do próprio programa instalado, escondido, e desliga ao sair. Não baixa nem altera nada do Stremio.

const path = require('path');
const net = require('net');
const fsx = require('./util/fsx');

const PORT = 11470;

function listening(port = PORT) {
  return new Promise(resolve => {
    const s = net.connect({ host: '127.0.0.1', port });
    const end = v => { s.destroy(); resolve(v); };
    s.setTimeout(800, () => end(false));
    s.once('connect', () => end(true));
    s.once('error', () => end(false));
  });
}

function createStremioServer({ getExe = () => '', env = process.env, log = () => {}, spawn = null, isUp = listening, waitMs = 10000, stepMs = 250 }) {
  let child = null;
  let turn = 0;
  let starting = null; // abrir, fechar e abrir de novo depressa não liga dois servidores

  async function findDir() {
    const exe = getExe();
    const dirs = [exe && path.dirname(exe), ...[env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs'), env.ProgramFiles].filter(Boolean)
      .flatMap(b => [path.join(b, 'Stremio'), path.join(b, 'LNV', 'Stremio-4')])].filter(Boolean);
    for (const d of dirs) if (await fsx.isFile(path.join(d, 'stremio-runtime.exe')) && await fsx.isFile(path.join(d, 'server.js'))) return d;
    return '';
  }

  /** { ok } no ar; { ok: false, missing } quando o Stremio não está instalado. */
  function ensure() {
    if (!starting) { const p = starting = launch().finally(() => { if (starting === p) starting = null; }); }
    return starting;
  }
  async function launch() {
    const mine = turn;
    if (await isUp()) return { ok: true, own: !!child };
    const dir = await findDir();
    if (!dir) return { ok: false, missing: true };
    if (mine !== turn) return { ok: false }; // desligado enquanto procurava
    const me = child = (spawn || require('child_process').spawn)(path.join(dir, 'stremio-runtime.exe'), ['server.js'], { cwd: dir, windowsHide: true, stdio: 'ignore' });
    me.on('error', e => { log('[fork:stremio] servidor', e.message); if (child === me) child = null; });
    me.on('exit', () => { if (child === me) child = null; });
    for (let t = 0; t < waitMs && child === me; t += stepMs) {
      if (await isUp()) return { ok: true, own: true };
      await new Promise(r => setTimeout(r, stepMs));
    }
    log('[fork:stremio] o servidor não respondeu');
    return { ok: false };
  }
  function stop() {
    const c = child;
    child = null;
    turn++;
    starting = null;
    if (c) { try { c.kill(); } catch (e) { log('[fork:stremio] desligar', e.message); } }
  }
  return { ensure, stop, findDir };
}

module.exports = { createStremioServer, listening, PORT };
