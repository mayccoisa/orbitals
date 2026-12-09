'use strict';
// [FORK] Jogos Locais: reencontrar um jogo que mudou de lugar (docs/JOGOS-LOCAIS-SAUDE-PLAN.md, D4 e D6).
//
// Onde procura, do mais forte para o mais fraco:
//   1. o mesmo caminho em outra letra de HD (D:\Jogos\Hades → F:\Jogos\Hades);
//   2. um .exe com o mesmo nome dentro das pastas monitoradas, pontuado pela pasta e pelo tamanho;
//   3. uma pasta com o nome do jogo dentro das pastas monitoradas, mesmo com o .exe renomeado.
// "Certo" (corrigir sozinho, D6) = um único candidato com o mesmo nome de .exe e o mesmo tamanho. Qualquer dúvida
// fica "provável" e espera a pessoa aceitar.
// Sem I/O aqui: quem chama passa o índice de .exe, as letras de HD que existem e uma função de tamanho assíncrona.

const path = require('path');

const GENERIC = new Set([
  'game', 'launcher', 'start', 'play', 'client', 'main', 'app', 'bin', 'shipping', 'win64', 'win32',
  'x64', 'x86', 'loader', 'run', 'bootstrap'
]);

function looseName(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function words(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .split(/[^a-z0-9]+/).filter(w => w.length >= 2);
}

// 0..1: quanto o nome de uma pasta se parece com o título ou com o nome antigo da pasta
function folderLikeness(folderName, names) {
  const f = looseName(folderName);
  if (!f) return 0;
  let best = 0;
  for (const n of names) {
    const l = looseName(n);
    if (!l) continue;
    if (l === f) return 1;
    if ((l.length >= 4 && f.includes(l)) || (f.length >= 4 && l.includes(f))) best = Math.max(best, 0.8);
    const a = new Set(words(folderName));
    const b = words(n);
    if (a.size && b.length) {
      const hit = b.filter(w => a.has(w)).length;
      best = Math.max(best, hit / Math.max(a.size, b.length));
    }
  }
  return best;
}

const isWinAbs = p => /^[a-zA-Z]:[\\/]/.test(String(p || ''));

// onde fica a pasta raiz do jogo no lugar novo, guardando a posição do .exe dentro dela
// (Hades II\Ship\Hades2.exe → a raiz é Hades II, não Ship)
function newInstallDir(oldInstallDir, oldExe, candExe) {
  if (oldInstallDir && oldExe) {
    const rel = path.win32.relative(oldInstallDir, oldExe);
    if (rel && !rel.startsWith('..') && !path.win32.isAbsolute(rel)) {
      const depth = rel.split(/[\\/]+/).length; // Ship\Hades2.exe = 2
      const candParts = String(candExe).split(/[\\/]+/);
      // o trecho de dentro precisa bater (mesmas subpastas), senão a raiz é a pasta do .exe
      const relDirs = rel.split(/[\\/]+/).slice(0, -1).map(x => x.toLowerCase());
      const candDirs = candParts.slice(candParts.length - depth, -1).map(x => x.toLowerCase());
      // sobra ao menos "F:\Pasta": a raiz do jogo nunca é a raiz do disco
      if (candParts.length - depth >= 2 && relDirs.join('\\') === candDirs.join('\\')) {
        return candParts.slice(0, candParts.length - depth).join('\\');
      }
    }
  }
  return path.win32.dirname(candExe);
}

/**
 * @param {object} o
 * @param {Array<{id,title,exePath,installDir,exeSize?}>} o.lost   jogos cujo .exe não existe mais
 * @param {Map<string,string[]>} o.exeIndex   nome do .exe em minúsculas → caminhos achados nas pastas monitoradas
 * @param {string[]} o.drives   letras de HD que existem agora, ex. ['C:', 'D:', 'F:']
 * @param {(p:string)=>Promise<number|null>} o.sizeOf   tamanho do arquivo, null se não existe
 * @returns {Promise<Array>} um resultado por jogo, na mesma ordem
 */
async function findMoved({ lost, exeIndex, drives = [], sizeOf, isJunkExe = () => false, mapLimit = null }) {
  const out = [];
  const sizeCache = new Map();
  const cachedSize = p => {
    const k = p.toLowerCase();
    if (!sizeCache.has(k)) sizeCache.set(k, Promise.resolve(sizeOf(p)).catch(() => null));
    return sizeCache.get(k);
  };
  // pastas raiz de jogo conhecidas pelo índice, para o caso do .exe renomeado
  const dirsByLoose = new Map();
  for (const list of exeIndex.values()) {
    for (const f of list) {
      const dir = path.win32.dirname(f);
      const key = looseName(path.win32.basename(dir));
      if (!key) continue;
      if (!dirsByLoose.has(key)) dirsByLoose.set(key, []);
      dirsByLoose.get(key).push(f);
    }
  }

  for (const g of lost) {
    const exeName = path.win32.basename(String(g.exePath || ''));
    const exeLow = exeName.toLowerCase();
    const exeBaseLoose = looseName(path.win32.basename(exeName, path.win32.extname(exeName)));
    const generic = GENERIC.has(exeBaseLoose);
    const oldFolder = g.installDir ? path.win32.basename(g.installDir) : '';
    const names = [g.title, oldFolder].filter(Boolean);
    const cands = new Map(); // caminho em minúsculas → candidato

    const add = (exe, score, reason, sameName) => {
      const k = exe.toLowerCase();
      const prev = cands.get(k);
      if (!prev || prev.score < score) cands.set(k, { exe, score, reason, sameName });
    };

    // 1. mesmo caminho em outra letra de HD
    if (isWinAbs(g.exePath)) {
      const letter = g.exePath.slice(0, 2).toUpperCase();
      for (const d of drives) {
        if (d.toUpperCase() === letter) continue;
        add(d.toUpperCase() + g.exePath.slice(2), 90, 'drive', true);
      }
    }

    // 2. mesmo nome de .exe nas pastas monitoradas
    for (const f of exeIndex.get(exeLow) || []) {
      const dir = path.win32.dirname(f);
      const like = Math.max(
        folderLikeness(path.win32.basename(dir), names),
        folderLikeness(path.win32.basename(path.win32.dirname(dir)), names)
      );
      // game.exe solto em qualquer pasta não diz nada: precisa da pasta parecida
      if (generic && like < 0.5) continue;
      add(f, 50 + Math.round(like * 30), 'exe', true);
    }

    // 3. pasta com o nome do jogo, .exe renomeado
    for (const n of names) {
      for (const f of dirsByLoose.get(looseName(n)) || []) {
        const fb = looseName(path.win32.basename(f, '.exe'));
        // desinstalador, crash handler, redist… numa pasta com o nome do jogo não são o jogo
        if (isJunkExe(f) || (GENERIC.has(fb) && !generic)) continue;
        add(f, 40, 'folder', false);
      }
    }

    // tamanho: confere os candidatos (e descarta o da troca de HD que não existe)
    const all = [...cands.values()];
    const sizes = mapLimit
      ? await mapLimit(all, 8, c => cachedSize(c.exe))
      : await Promise.all(all.map(c => cachedSize(c.exe)));
    const list = [];
    for (let i = 0; i < all.length; i++) {
      const c = all[i];
      const size = sizes[i];
      if (size == null) continue;
      const sameSize = Number.isFinite(g.exeSize) && g.exeSize > 0 && size === g.exeSize;
      list.push({ ...c, size, sameSize, score: c.score + (sameSize ? 40 : 0) });
    }
    list.sort((a, b) => b.score - a.score || a.exe.localeCompare(b.exe));

    const best = list[0] || null;
    const certain = !!best && best.sameName && best.sameSize && list.length === 1;
    out.push({
      id: g.id,
      best: best ? { exePath: best.exe, installDir: newInstallDir(g.installDir, g.exePath, best.exe), reason: best.reason } : null,
      candidates: list.slice(0, 3).map(c => ({
        exePath: c.exe,
        installDir: newInstallDir(g.installDir, g.exePath, c.exe),
        reason: c.reason,
        sameSize: c.sameSize
      })),
      confidence: !best ? 'none' : certain ? 'certain' : 'likely'
    });
  }
  return out;
}

// Varredura de "novos" (fatia 3): um achado cujo .exe é o de um jogo que sumiu não é jogo novo, é o mesmo jogo em
// outro lugar. Mesmo nome de .exe e, quando os dois tamanhos são conhecidos, o mesmo tamanho; sem tamanho, a pasta
// precisa parecer com o nome do jogo ou com a pasta antiga. Cada jogo sumido casa com um achado só (o mais certo).
// found: [{ caminhoExe, pastaRaiz, size }]; lost: [{ id, title, exePath, installDir, exeSize }]
// Devolve Map(índice do achado -> { game, sameSize }).
function matchMovedInScan(found, lost) {
  const byExe = new Map();
  for (const g of lost || []) {
    const k = path.win32.basename(String(g.exePath || '')).toLowerCase();
    if (!k) continue;
    if (!byExe.has(k)) byExe.set(k, []);
    byExe.get(k).push(g);
  }
  const best = new Map(); // id do jogo -> { idx, rank, sameSize }
  (found || []).forEach((f, idx) => {
    const cands = byExe.get(path.win32.basename(String(f.caminhoExe || '')).toLowerCase());
    if (!cands) return;
    for (const g of cands) {
      const known = g.exeSize > 0 && f.size > 0;
      if (known && g.exeSize !== f.size) continue;
      const like = folderLikeness(path.win32.basename(String(f.pastaRaiz || '')), [g.title, path.win32.basename(String(g.installDir || ''))]);
      if (!known && like < 0.5) continue;
      const rank = (known ? 2 : 0) + like;
      const prev = best.get(g.id);
      if (!prev || rank > prev.rank) best.set(g.id, { idx, rank, sameSize: known, game: g });
    }
  });
  const out = new Map();
  for (const b of best.values()) {
    const prev = out.get(b.idx);
    if (!prev || b.rank > prev.rank) out.set(b.idx, b);
  }
  for (const [k, v] of out) out.set(k, { game: v.game, sameSize: v.sameSize });
  return out;
}

module.exports = { findMoved, newInstallDir, folderLikeness, looseName, matchMovedInScan };
