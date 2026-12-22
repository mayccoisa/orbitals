'use strict';
// Aperta um atalho no Windows de verdade (keybd_event), como o Armoury Crate faz quando o M1 ou o M2 do Ally é apertado.
// Só chame depois de confirmar que o atalho está registrado pelo app do teste: senão a tecla iria para outro programa.
const path = require('path');
const { execFileSync } = require('child_process');

const VK = { ctrl: 0x11, shift: 0x10, alt: 0x12 };
function teclas(atalho) {
  return String(atalho).split('+').map(p => {
    const k = p.trim().toLowerCase();
    if (VK[k]) return VK[k];
    const f = /^f(\d{1,2})$/.exec(k);
    if (f && +f[1] >= 1 && +f[1] <= 24) return 0x6F + Number(f[1]);
    if (/^[a-z0-9]$/.test(k)) return k.toUpperCase().charCodeAt(0);
    throw new Error('tecla desconhecida: ' + p);
  });
}

function apertarAtalho(atalho) {
  const vks = teclas(atalho);
  const linhas = [
    `$k = Add-Type -PassThru -Name K -Namespace OrbE2E -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);'`,
    ...vks.map(v => `$k::keybd_event(${v},0,0,[UIntPtr]::Zero); Start-Sleep -Milliseconds 30`),
    ...[...vks].reverse().map(v => `$k::keybd_event(${v},0,2,[UIntPtr]::Zero)`)
  ];
  const ps = path.join(process.env.WINDIR || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  execFileSync(ps, ['-NoProfile', '-NonInteractive', '-Command', linhas.join('\n')], { windowsHide: true, timeout: 20000, stdio: 'ignore' });
}

module.exports = { apertarAtalho, teclas };
