#!/usr/bin/env node
// Portão do ROG Ally: M1, M2, volume e ícones (pedido do dono, 22/12/2026: "nunca mais perca essa interação").
// Roda antes de gerar qualquer versão, Nightling ou estável (scripts/fork-release.js). Mais duro que a suíte comum:
// teste pulado, pendente (todo), apagado ou arquivo que sumiu também barra. Não existe opção para pular.
// Uso: node scripts/portao-ally.mjs
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sabotar } from './ally-sabotagem.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// arquivo → mínimo de testes; suba o número ao acrescentar, nunca desça
export const CONTRATOS = {
  'tests/fork/ally-config-real.test.js': 19, // a configuração de verdade do Ally do dono: foi o que faltou na nightling.3
  'tests/fork/ally-matriz.test.js': 80, // tecla × aparelho × modo × momento de risco
  'tests/fork/ally-maratona.test.js': 7, // 280 histórias de uso sorteadas, sempre as mesmas
  'tests/fork/ally-caminho.test.js': 21, // da tela até o chip, e as cercas
  'tests/fork/ally-botoes-contrato.test.js': 20,
  'tests/fork/volume-barra.test.js': 5, // o nível chega à tela sem nunca mexer nas teclas
  'tests/fork/icones-contrato.test.js': 4,
  'tests/fork/ally-controller.test.js': 25,
  'tests/fork/guide-m1-hotkey.test.js': 8
};

export function julgar(tap, minimo) {
  const n = k => Number((new RegExp(`^# ${k} (\\d+)`, 'm').exec(tap) || [])[1] ?? NaN);
  const r = { passou: n('pass'), falhou: n('fail'), pulado: n('skipped'), pendente: n('todo'), cancelado: n('cancelled') };
  const erros = [];
  if (Number.isNaN(r.passou)) erros.push('os testes não rodaram');
  if (r.falhou || r.cancelado) erros.push(`${r.falhou + r.cancelado} falharam`);
  if (r.pulado) erros.push(`${r.pulado} pulados`);
  if (r.pendente) erros.push(`${r.pendente} pendentes`);
  if (r.passou < minimo) erros.push(`só ${r.passou} de no mínimo ${minimo} passaram`);
  return erros;
}

export function rodar(contratos = CONTRATOS, raiz = REPO) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  let ok = true;
  for (const [arq, minimo] of Object.entries(contratos)) {
    let erros, tap = '';
    if (!fs.existsSync(path.join(raiz, arq))) erros = ['o arquivo sumiu'];
    else {
      const p = spawnSync(process.execPath, ['--test', '--test-reporter=tap', arq], { cwd: raiz, env, encoding: 'utf8', timeout: 240000, windowsHide: true, maxBuffer: 32 * 1048576 });
      tap = String(p.stdout || '') + String(p.stderr || '');
      erros = julgar(tap, minimo);
      if (p.status !== 0 && !erros.length) erros.push(`saiu com código ${p.status}`);
    }
    console.log(`[portao-ally] ${erros.length ? 'BARRADO' : 'ok'}  ${arq}${erros.length ? ': ' + erros.join(', ') : ''}`);
    if (!erros.length) continue;
    ok = false;
    for (const l of tap.split(/\r?\n/)) if (/^\s*not ok|# SKIP|# TODO|^\s+error:/i.test(l)) console.log('   ' + l.trim());
  }
  return ok;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  if (!rodar()) { console.error('[portao-ally] M1, M2, volume ou ícones do ROG Ally quebrados: versão não sai. Leia .claude/skills/ally-botoes/SKILL.md.'); process.exit(1); }
  // os testes passam; agora a prova de que eles reprovam quando o código quebra
  const vivas = await sabotar();
  for (const e of vivas) console.error('[portao-ally] BARRADO  ' + e);
  if (vivas.length) { console.error('[portao-ally] Há quebra que os testes não percebem: versão não sai. Leia .claude/skills/ally-botoes/SKILL.md.'); process.exit(1); }
  console.log('[portao-ally] Falta o que só o aparelho prova: no Ally, node scripts/ally-conferir.mjs e apertar M1 e M2 no boot console.');
}
