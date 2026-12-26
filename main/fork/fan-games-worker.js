'use strict';
// [FORK] Roda o atualizador de um fan game fora do processo principal: criar o processo lê o .exe no disco do jogo, e com
// o HD parado isso segurava a tela inteira por segundos. Devolve as linhas que ele escreve e o código de saída.
// Ele escreve num arquivo e roda solto (detached): fechar o Orbitals no meio da troca não pode parar o programa.
const { workerData, parentPort } = require('worker_threads');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { exe, args, cwd, out } = workerData;
const TICK = 200;
fs.mkdirSync(path.dirname(out), { recursive: true });
const fd = fs.openSync(out, 'w'); // esta linha de execução é só do atualizador: aqui esperar o disco não segura ninguém
let child = null, killed = false, pos = 0, rest = '';

function drain(last) {
  const buf = Buffer.alloc(65536);
  const rfd = fs.openSync(out, 'r');
  try { for (let n; (n = fs.readSync(rfd, buf, 0, buf.length, pos)) > 0;) { pos += n; rest += buf.toString('utf8', 0, n); } } finally { fs.closeSync(rfd); }
  const lines = rest.split(/\r?\n/);
  rest = last ? '' : lines.pop().slice(-4000);
  for (const line of lines) if (line) parentPort.postMessage({ line: line.slice(0, 1000) });
}
const timer = setInterval(() => drain(false), TICK);
function end(m) {
  clearInterval(timer);
  try { drain(true); fs.closeSync(fd); fs.rmSync(out, { force: true }); } catch (e) { parentPort.postMessage({ note: e.message }); }
  parentPort.postMessage(m);
  parentPort.close();
}

try {
  child = spawn(exe, args, { cwd, windowsHide: true, detached: true, stdio: ['ignore', fd, 'ignore'] });
  child.once('error', e => end({ error: e.message }));
  child.once('exit', code => end({ code: code == null ? -1 : code }));
  if (child.pid) {
    parentPort.postMessage({ pid: child.pid });
    if (killed) child.kill();
    try { os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) { parentPort.postMessage({ note: 'prioridade: ' + e.message }); }
  }
} catch (e) { end({ error: e.message }); }
parentPort.on('message', () => { killed = true; if (child) child.kill(); }); // o único recado é parar
