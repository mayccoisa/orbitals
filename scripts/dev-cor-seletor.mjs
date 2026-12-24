// Ambiente de teste da cor do seletor (docs/COR-DO-SELETOR-PLAN.md): abre o app em janela, no Console, com dados fictícios
// em dev-cor-seletor-data\, que ficam entre uma abertura e outra para conferir que a cor continua. O data\ real não é tocado.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dados = path.join(REPO, 'dev-cor-seletor-data');
const f = path.join(dados, 'config.json');
const electron = createRequire(import.meta.url)('electron'); // numa worktree, acha o do checkout principal
if (!fs.existsSync(f)) {
  fs.mkdirSync(dados, { recursive: true });
  spawnSync(process.execPath, [path.join(REPO, 'scripts', 'dev-seed.js'), dados], { stdio: 'ignore' });
  const { version } = JSON.parse(fs.readFileSync(path.join(REPO, 'package.json'), 'utf8'));
  const cfg = JSON.parse(fs.readFileSync(f, 'utf8'));
  cfg.setupDone = true;
  cfg.ui = { ...cfg.ui, forkTheme: 'console', startMode: 'console', startFullscreen: false, updateCheck: false, closeAction: 'quit', language: 'pt', lastSeenVersion: version };
  fs.writeFileSync(f, JSON.stringify(cfg));
}
const env = { ...process.env, ORBITALS_DATA_DIR: dados, ORBITALS_SEM_CHIP: '1' };
delete env.ELECTRON_RUN_AS_NODE;
spawn(electron, ['.', '--windowed'], { cwd: REPO, env, stdio: 'ignore', detached: true }).unref();
