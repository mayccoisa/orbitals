#!/usr/bin/env node
// Gera docs/MAPA-INTERACOES.md a partir de scripts/regressao/mapa.json, que é a fonte única dos casos.
// Uso: node scripts/regressao/gerar-doc.mjs            reescreve o .md
//      node scripts/regressao/gerar-doc.mjs --conferir só confere; sai com 1 se o .md estiver desatualizado
// O texto fixo do fim (contratos, como rodar, sem cobertura) mora em scripts/regressao/doc-fim.md.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(AQUI, '..', '..');
export const MAPA = path.join(AQUI, 'mapa.json');
export const DOC = path.join(REPO, 'docs', 'MAPA-INTERACOES.md');
const FIM = path.join(AQUI, 'doc-fim.md');

const NOME = { padrao: 'Padrão', console: 'Console' };
const LAY = { 'platform-hub': 'Hub no topo', 'recomp-hub': 'Menu lateral', shelf3d: 'Prateleira 3D' };

const passos = l => (l || []).map(p =>
  p.ateQue ? `${p.tecla} (${p.botao}) até chegar`
    : p.tecla ? `${p.tecla} (${p.botao})`
      : p.js ? `preparo por API: \`${p.js.length > 40 ? p.js.slice(0, 40) + '…' : p.js}\``
        : p.esperar ? `espera ${p.esperar} ms` : ''
).filter(Boolean).join(', ');

export function gerarDoc(mapa) {
  const out = [];
  out.push('# Mapa de interações do Orbitals Game', '');
  out.push('Versão legível de `scripts/regressao/mapa.json`. Cada linha é um caso do roteiro de regressão (`scripts/regressao/rodar.mjs`); o id liga a linha ao caso e ao print `<id>.png` da rodada. Este arquivo é gerado: edite o `mapa.json` e rode `node scripts/regressao/gerar-doc.mjs`.', '');
  out.push('## Teclas', '', '| Tema | Teclado e botão do controle |', '|---|---|');
  for (const t of ['padrao', 'console']) out.push(`| ${NOME[t]} | ${mapa.teclas[t]} |`);
  out.push('');
  for (const tema of ['padrao', 'console']) {
    out.push(`## Tema ${NOME[tema]}`, '');
    const grupos = new Map();
    for (const c of mapa.casos.filter(x => x.tema === tema)) {
      const k = (c.layout ? LAY[c.layout] + ' · ' : '') + c.tela;
      if (!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push(c);
    }
    for (const [k, lista] of grupos) {
      out.push(`### ${k}`, '', '| Caso | Preparo | Tecla (botão) | O que acontece | Observação |', '|---|---|---|---|---|');
      for (const c of lista) {
        const esp = (c.espera || []).map(a => a.descricao).join('; ');
        const obs = [c.observacao || '', c.conhecido === 'falha' ? `Falha conhecida: ${c.motivoConhecido}` : ''].filter(Boolean).join(' ');
        out.push(`| \`${c.id}\` | ${passos(c.preparo) || 'tela inicial'} | ${passos(c.entrada) || 'nenhuma'} | ${esp} | ${obs.replace(/\|/g, '\\|')} |`);
      }
      out.push('');
    }
  }
  out.push(fs.readFileSync(FIM, 'utf8'));
  return out.join('\n').replace(/\|  \|/g, '| |');
}

// true quando o .md em disco é exatamente o que o mapa gera (fim de linha ignorado)
export function docEmDia() {
  if (!fs.existsSync(DOC)) return false;
  const norm = s => s.replace(/\r\n/g, '\n');
  return norm(fs.readFileSync(DOC, 'utf8')) === norm(gerarDoc(JSON.parse(fs.readFileSync(MAPA, 'utf8'))));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--conferir')) {
    const ok = docEmDia();
    console.log(ok ? 'docs/MAPA-INTERACOES.md em dia com o mapa.json' : 'docs/MAPA-INTERACOES.md desatualizado: rode node scripts/regressao/gerar-doc.mjs');
    process.exit(ok ? 0 : 1);
  }
  fs.writeFileSync(DOC, gerarDoc(JSON.parse(fs.readFileSync(MAPA, 'utf8'))));
  console.log('docs/MAPA-INTERACOES.md regerado a partir do mapa.json');
}
