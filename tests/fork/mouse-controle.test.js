'use strict';
// Controle como mouse nos programas (docs/MOUSE-CONTROLE-PLAN.md, fatia 3): roda o trecho de verdade do padwatch no PowerShell.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const src = fs.readFileSync(path.join(__dirname, '../../main/padwatch.js'), 'utf8').replace(/\r\n/g, '\n');

test('padwatch: velocidade pela tela e toque curto em L3 + R3', { skip: process.platform !== 'win32' }, () => {
  const conta = src.match(/ {2}public static double\[\] StickStep[\s\S]*?\n {2}}\n/)[0];
  const toque = src.match(/ {2}if \(\$mouseTap\) \{[\s\S]*?\n {2}}\n/)[0];
  const ps = `Add-Type -TypeDefinition @"
using System; public static class M { ${conta} }
"@
function ReleaseClick() { Write-Output "SOLTA" }
function Cruza($w) { $t = 0; $i = 0; while ($t -lt $w -and $i -lt 500) { $t += [M]::StickStep(32767, 0, $w, 16)[0]; $i++ }; $i * 16 }
"T " + (Cruza 1280) + " " + (Cruza 3840)
"P " + ([M]::StickStep(5000, 0, 1920, 16)[0]) + " " + [int]([M]::StickStep(0, 32767, 1920, 16)[1] -lt 0)
$mouse = $true; $mouseTap = $true; $told = $false; $tapAt = 0; $menu = $false; $coverOn = $true; $front = $true
$C0 = 0xC0
foreach ($p in @(@(0,0,0,1), @(50,0,0,0), @(100,0x40,0,0), @(120,$C0,0,0), @(300,0,0,0), @(1000,$C0,0,0), @(1100,0,0,0), @(2000,$C0,0,0), @(2900,0,0,0), @(4000,$C0,0,0), @(4100,0,1,0), @(5000,0,0,0))) {
  $ms = $p[0]; $mb = $p[1]; $front = ($p[2] -eq 0); $coverOn = ($p[3] -eq 1)
  ${toque}
}
"FIM " + $mouse`;
  const f = path.join(os.tmpdir(), `orb-mouse-${process.pid}.ps1`);
  try {
    fs.writeFileSync(f, '\ufeff' + ps);
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', f], { encoding: 'utf8', windowsHide: true, timeout: 30000 });
    const l = r.stdout.trim().split(/\r?\n/);
    const [, hd, uhd] = l[0].split(' ').map(Number);
    assert.ok(hd > 800 && hd < 1000 && Math.abs(hd - uhd) < 40, 'cruza a tela em ~0,9 s em 720p e em 4K: ' + l[0] + r.stderr);
    assert.equal(l[1], 'P 0 1', 'zona morta, e para cima é para cima');
    assert.deepEqual(l.slice(2), ['MOUSE 1', 'SOLTA', 'MOUSE 0', 'MOUSE 1', 'FIM True'], 'avisa quando a tela de início sai, desliga, liga, e segurar ou trocar de janela não mexe');
  } finally { fs.rmSync(f, { force: true }); }
});

test('programa dos Apps nasce com o mouse ligado, menos se a pessoa desligou nas Configurações', () => {
  const main = fs.readFileSync(path.join(__dirname, '../../main.js'), 'utf8');
  assert.match(main, /watchPad\(\{ mouse: a\.padMouse !== false, onMouse: fork\.onPadMouse/);
  assert.equal((main.match(/onMouse:/g) || []).length, 1, 'jogo não ganha o atalho');
});
