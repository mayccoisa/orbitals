// Ambiente de teste das contas da Steam na nuvem (docs/STEAM-CONTAS-NUVEM-PLAN.md). Abre o "aparelho 1"; quando ele fecha,
// abre o "aparelho 2", vazio, ligado à mesma conta de mentira. A conta vive na memória: fechou tudo, a chave some dela.
// Os dados ficam em dev-steam-contas-data\, apagados no início e no fim. O data\ real não é lido nem gravado.
// A Steam é a deste PC: a chave que você digitar é conferida na Steam, e Instalar abre a Steam de verdade.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HUB, servidor } from './dev-steam-contas-hub.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = path.join(REPO, 'dev-steam-contas-data');
const electron = createRequire(import.meta.url)('electron'); // numa worktree, acha o do checkout principal
const { version } = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8'));
const srv = await servidor();
fs.rmSync(base, { recursive: true, force: true });
for (const n of [1, 2]) {
  const dados = path.join(base, 'aparelho-' + n);
  fs.mkdirSync(dados, { recursive: true });
  spawnSync(process.execPath, [path.join(REPO, 'scripts', 'dev-seed.js'), dados], { stdio: 'ignore' });
  const f = path.join(dados, 'config.json'), cfg = JSON.parse(fs.readFileSync(f, 'utf8'));
  cfg.setupDone = true;
  cfg.ui = { ...cfg.ui, forkTheme: 'console', startMode: 'console', startFullscreen: false, updateCheck: false, closeAction: 'quit', language: 'pt', lastSeenVersion: version };
  fs.writeFileSync(f, JSON.stringify(cfg));
  console.log(n === 1 ? 'Aparelho 1: salve a chave e responda à pergunta. Depois feche a janela.' : 'Aparelho 2: abra Biblioteca, Steam, e espere uns 15 segundos.');
  const env = { ...process.env, ORBITALS_DATA_DIR: dados, ORBITALS_SEM_CHIP: '1', ORBITALS_TEST_HUB: srv.url, ORBITALS_TEST_HUB_KEY: HUB };
  delete env.ELECTRON_RUN_AS_NODE;
  await new Promise(r => spawn(electron, ['.', '--windowed'], { cwd: REPO, env, stdio: 'ignore' }).on('exit', r));
}
srv.fechar();
fs.rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); // a chave digitada não fica para trás
