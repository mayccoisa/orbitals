'use strict';
// Um "jogo" de verdade para os testes de pausa: um .exe próprio, sem janela, que grava um contador num arquivo.
// O exe do Node não serve: a suíte roda com o electron.exe, que não abre copiado sozinho e que o app se recusa a
// suspender (é o próprio Orbitals).
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = `using System; using System.IO; using System.Threading;
class P { static void Main(string[] a) { int n = 0; while (true) { try { File.WriteAllText(a[0], (++n).ToString()); } catch (IOException) { } Thread.Sleep(40); } } }`;

// Compila com o csc do .NET Framework (vem no Windows) e devolve o caminho; '' quando o PC não tem o compilador
function compilarJogoFalso(exe) {
  const csc = ['Framework64', 'Framework'].map(d => path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', d, 'v4.0.30319', 'csc.exe')).find(f => fs.existsSync(f));
  if (!csc) return '';
  const src = exe + '.cs';
  fs.writeFileSync(src, SRC);
  execFileSync(csc, ['/nologo', '/target:winexe', `/out:${exe}`, src], { stdio: 'ignore', windowsHide: true });
  return exe;
}

module.exports = { compilarJogoFalso };
