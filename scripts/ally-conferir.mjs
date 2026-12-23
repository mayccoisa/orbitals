#!/usr/bin/env node
// Conferência NO ROG Ally, depois de instalar uma versão: lê o log do Orbitals (só lê) e diz se, na última abertura, o M1 e
// o M2 foram gravados no controle. É a parte que nenhum teste no PC de quem publica consegue provar.
// Uso: node scripts/ally-conferir.mjs [pasta data ou boxshelf.log]
//      sem caminho, acha a pasta pelo boot no modo Console registrado no Windows.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export function conferir(texto) {
  const linhas = String(texto || '').split(/\r?\n/);
  // uma segunda cópia que só dá foco à janela aberta também escreve "Starting": não é uma abertura
  let ini = -1;
  linhas.forEach((l, i) => {
    if (/\] Starting Orbitals Game /.test(l) && !linhas.slice(i + 1, i + 4).some(x => /Already running, focusing/.test(x))) ini = i;
  });
  if (ini < 0) return { ok: false, versao: '', motivo: 'o log não tem nenhuma abertura do Orbitals' };
  const versao = (/Starting Orbitals Game (\S+)/.exec(linhas[ini]) || [])[1] || '';
  const sessao = linhas.slice(ini);
  const ultima = re => sessao.reduce((n, l, i) => (re.test(l) ? i : n), -1);
  const nao = motivo => ({ ok: false, versao, motivo });
  const gravou = ultima(/\[fork:ally\] M1\/M2: abrem o Guia/);
  if (ultima(/\[fork:ally\] controle encontrado/) < 0 && gravou < 0) return nao('o controle do Ally não foi encontrado nesta abertura');
  if (gravou < 0) {
    const porque = sessao.find(l => /M1\/M2 não/.test(l));
    return nao(porque ? porque.replace(/^\[[^\]]*\]\s*/, '') : 'o M1/M2 não foi gravado no controle, e o log não diz por quê');
  }
  const falhou = ultima(/\[fork:ally\] M1\/M2 (não gravados|não regravados|: de volta)|M1\/M2: de volta ao padrão/);
  if (falhou > gravou) return nao('a última gravação falhou: ' + sessao[falhou].replace(/^\[[^\]]*\]\s*/, ''));
  const presa = sessao.find(l => /ally key already taken/.test(l));
  if (presa) return nao('outro programa segura a tecla: ' + presa.replace(/^\[[^\]]*\]\s*/, ''));
  return { ok: true, versao, motivo: 'M1 e M2 gravados no controle' };
}

function acharLog(arg) {
  if (arg) return fs.statSync(arg).isDirectory() ? path.join(arg, 'boxshelf.log') : arg;
  const out = execFileSync('reg.exe', ['query', 'HKCU\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon', '/v', 'Shell'], { encoding: 'utf8', windowsHide: true });
  const m = /"([^"]+)[\\/]bin[\\/]MeuHubShellHost\.exe"/i.exec(out);
  if (!m) throw new Error('boot no modo Console desligado: passe a pasta data do Orbitals');
  return path.join(m[1], 'boxshelf.log');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  let r;
  try { r = conferir(fs.readFileSync(acharLog(process.argv[2]), 'utf8')); } catch (e) { r = { ok: false, versao: '', motivo: e.message }; }
  console.log(`[ally-conferir] ${r.ok ? 'OK' : 'REPROVADO'} ${r.versao}: ${r.motivo}`);
  if (r.ok) console.log('[ally-conferir] Falta o dedo: aperte M1 e M2 agora e aos 5 min do login, sem abrir a área de trabalho.');
  process.exit(r.ok ? 0 : 1);
}
