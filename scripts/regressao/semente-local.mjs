// Jogos Locais da regressão: semeia local-library.json na pasta isolada (formato de main/fork/local-library.js,
// createLocalLibraryManager) com três jogos falsos cujos executáveis o próprio teste cria dentro dessa pasta.
// O executável é um programa C# mínimo compilado pelo csc do .NET Framework que vem no Windows: abre sem janela,
// espera SEGUNDOS e sai. Nada aqui aponta para caminho pessoal; tudo mora em os.tmpdir().
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const SEGUNDOS = 9; // 9 s: dá tempo de voltar ao menu no meio da sessão (DESKTOP-LANCAMENTO D4)
export const LOCAIS = [
  { id: 'local-0e2e00000001', title: 'E2E Alfa' }, // o que o caso de jogar abre
  { id: 'local-0e2e00000002', title: 'E2E Beta' },
  { id: 'local-0e2e00000003', title: 'E2E Gama' }
];
export const JOGAVEL = LOCAIS[0];

export const CSC = path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
let exeCache = null;
// compila uma vez por rodada, numa pasta temporária própria; cada pasta de dados recebe a sua cópia
function compilar() {
  if (exeCache && fs.existsSync(exeCache)) return exeCache;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-regressao-exe-'));
  const src = path.join(dir, 'JogoFalso.cs');
  fs.writeFileSync(src, `class P { static void Main() { System.Threading.Thread.Sleep(${SEGUNDOS * 1000}); } }\n`);
  exeCache = path.join(dir, 'JogoFalso.exe');
  execFileSync(CSC, ['/nologo', '/target:winexe', `/out:${exeCache}`, src], { stdio: 'ignore' });
  return exeCache;
}

export function semearLocais(dados) {
  if (process.platform !== 'win32' || !fs.existsSync(CSC)) return false;
  const raiz = path.join(dados, 'jogos-teste');
  const exe = compilar();
  const games = LOCAIS.map((g, i) => {
    const installDir = path.join(raiz, g.title.replace(/\s+/g, '-'));
    fs.mkdirSync(installDir, { recursive: true });
    const exePath = path.join(installDir, 'JogoFalso.exe');
    fs.copyFileSync(exe, exePath);
    return { id: g.id, title: g.title, exePath, installDir, monitoredParent: raiz, driveTag: '', addedAt: Date.now() - (i + 1) * 60000 };
  });
  fs.writeFileSync(path.join(dados, 'local-library.json'), JSON.stringify({ pastas: [raiz], tagDriveAsFeature: false, games, historicoImportacoes: [] }, null, 2));
  return true;
}

export function limparCompilado() {
  if (exeCache) { try { fs.rmSync(path.dirname(exeCache), { recursive: true, force: true }); } catch (e) { console.warn('[regressao] não apagou o exe falso:', e.message); } }
}
