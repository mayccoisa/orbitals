// Sobe o Orbitals com dados isolados (mesma semente da régua) e coleta:
//   modo "main": sonda-perfil.cjs (requires, marcos, travadas, perfil de CPU do main)
//   modo "trace": trace de inicialização do Chromium (renderer) para quebrar o tempo até a 1ª pintura
// Uso: node rodar.mjs <repo> <saida> <main|trace> <rodadas>
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [repo, saida, modo, nArg] = process.argv.slice(2);
const n = +nArg || 3;
const EXE = path.join(repo, 'node_modules', 'electron', 'dist', 'electron.exe');
const AQUI = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORTA = 9333;

const dados = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-perfil-'));
spawnSync(process.execPath, [path.join(repo, 'scripts', 'dev-seed.js'), dados], { cwd: repo });

async function fechar(p) {
  try {
    const v = await (await fetch(`http://127.0.0.1:${PORTA}/json/version`, { signal: AbortSignal.timeout(1500) })).json();
    const ws = new WebSocket(v.webSocketDebuggerUrl);
    await new Promise((ok, no) => { ws.addEventListener('open', ok); ws.addEventListener('error', no); });
    ws.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
  } catch { /* já fechou */ }
  for (let k = 0; k < 40 && p.exitCode === null; k++) await sleep(250);
  if (p.exitCode === null) spawnSync('taskkill', ['/PID', String(p.pid), '/T', '/F']);
  await sleep(1500);
}

for (let i = 0; i < n; i++) {
  const dir = path.join(saida, `${modo}-${i}`);
  fs.mkdirSync(dir, { recursive: true });
  const env = { ...process.env, ORBITALS_DATA_DIR: dados, PERFIL_OUT: dir, PERFIL_SEG: '14' };
  delete env.ELECTRON_RUN_AS_NODE;
  const extra = modo === 'main'
    ? ['-r', path.join(AQUI, 'sonda-perfil.cjs')]
    : ['--trace-startup=toplevel,ipc,mojom,fonts,renderer.scheduler,blink,loading,devtools.timeline,disabled-by-default-devtools.timeline,v8,disabled-by-default-v8.cpu_profiler,navigation,browser,startup', '--trace-startup-format=json', `--trace-startup-file=${path.join(dir, 'trace.json')}`, '--trace-startup-duration=8'];
  const p = spawn(EXE, [...extra, '.', '--windowed', `--remote-debugging-port=${PORTA}`], { cwd: repo, stdio: 'ignore', windowsHide: true, env });
  await sleep(modo === 'main' ? 16000 : 12000);
  await fechar(p);
  console.log(`${modo} ${i + 1}/${n} ok`);
}
try { fs.rmSync(dados, { recursive: true, force: true }); } catch { /* o Electron pode segurar arquivo */ }
