'use strict';
// [FORK] Recompilações: a receita de compilação que cada jogo traz no recomplauncher.json (esquema público em
// recomplauncher.com/schema) e o jogo que roda de uma pasta fora do pacote (docs/RECOMP-SEM-LAUNCHER-PLAN.md, D3 e D8).
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');

const INPUT_RE = /\{(?:game|input:([a-zA-Z0-9_-]+))\}/g;
const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const ENV_BLOCKED = /^(recomplauncher_|path$|pathext$|temp$|tmp$|comspec$|systemroot$|windir$|node_options$|electron_)/i;
const DKB_STATE = 'dkb-install.json';

function isInsideDir(target, baseDir) {
  const b = path.resolve(baseDir).toLowerCase(), t = path.resolve(target).toLowerCase();
  return t === b || t.startsWith(b + path.sep);
}
const strs = v => (Array.isArray(v) ? v : []).filter(x => typeof x === 'string');
const inputsIn = s => [...String(s).matchAll(INPUT_RE)].map(m => m[1] || 'game');

// os arquivos que a receita pede: { id, label, optional, folder, extensions }
function recipeInputs(manifest) {
  const prep = manifest.prepare || {};
  const used = new Set([...strs(prep.args), ...Object.values(prep.env && typeof prep.env === 'object' ? prep.env : {})].flatMap(inputsIn));
  const listed = new Map((Array.isArray(manifest.inputs) ? manifest.inputs : []).filter(i => i && typeof i.id === 'string').map(i => [i.id, i]));
  return [...used].map(id => {
    const i = listed.get(id) || {}, formats = Array.isArray(i.formats) ? i.formats : [];
    return {
      id, label: String(i.label || '').slice(0, 200), optional: !!i.optional || /^dlc\w*$/i.test(id),
      folder: formats.length > 0 && formats.every(f => f && f.type === 'folder'),
      extensions: [...new Set(formats.flatMap(f => strs(f && f.extensions)).map(x => x.replace(/^\./, '').toLowerCase()).filter(x => /^[a-z0-9]{1,8}$/.test(x)))]
    };
  });
}

const hasPrepare = m => !!(m && m.prepare && typeof m.prepare === 'object' && strs(m.prepare.program).length);

async function readManifest(dir) {
  const f = path.join(dir, 'recomplauncher.json');
  const j = JSON.parse((await fsp.readFile(f, 'utf8')).replace(/^\uFEFF/, ''));
  return j && typeof j === 'object' ? j : null;
}

// Jogo já montado que o library.json guarda sem programa ("exe": null, visto no OpenJamboree 0.4.18): o próprio
// recomplauncher.json diz qual é. Só quando dá para abrir igual ao RecompLauncher: preparo feito, programa na pasta do
// jogo e nenhum argumento ou variável (o Orbitals não monta esses). '' = continua aguardando configuração.
async function builtProgram(game) {
  let m;
  try { m = await readManifest(game.dir); } catch (e) { if (e.code !== 'ENOENT') throw e; return ''; }
  const start = m && m.start && typeof m.start === 'object' ? m.start : {};
  // qualquer formato conta: receita torta não vira jogo pronto
  const has = v => !!v && (typeof v !== 'object' || Object.keys(v).length > 0);
  if ((has(m && m.prepare) && !game.setUp) || has(start.args) || has(start.env)) return '';
  // só o primeiro .exe da lista: os seguintes podem ser o instalador do pacote (visto no Astral Chain)
  const rel = strs(start.program).find(p => /\.exe$/i.test(p));
  if (!rel || path.isAbsolute(rel)) return '';
  const full = path.resolve(game.dir, rel);
  return isInsideDir(full, game.dir) && await fsp.stat(full).then(st => st.isFile(), () => false) ? full : '';
}

// O jogo que abre de fora do pacote guarda na própria pasta o que o construiu. Só o formato do Donkey Kong existe hoje.
async function readOutside(exe) {
  const dest = path.dirname(exe), f = path.join(dest, DKB_STATE);
  let j;
  try { j = JSON.parse(await fsp.readFile(f, 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') throw e; return { kind: '', dest, version: '', at: 0 }; }
  const same = j && typeof j.destination === 'string' && path.resolve(j.destination).toLowerCase() === path.resolve(dest).toLowerCase();
  const version = String((j && j.release) || '').split('+')[0].slice(0, 60);
  if (!same || j.format !== 1 || !version) return { kind: '', dest, version: '', at: 0 };
  return { kind: 'dkb', dest, version, at: Math.floor((await fsp.stat(f)).mtimeMs) };
}

// Acrescenta a cada jogo lido `recipe` e `outside`. Roda no worker da biblioteca.
async function addRecipes(games, warnings = []) {
  await Promise.all(games.map(async g => {
    try {
      const m = await readManifest(g.dir);
      if (hasPrepare(m)) {
        const inputs = recipeInputs(m), saved = g.setupInputs || {};
        for (const i of inputs) i.ok = !!saved[i.id] && await fsp.access(String(saved[i.id])).then(() => true, () => false);
        g.recipe = { keeps: !!m.prepare.keeps_copy, inputs };
      }
    } catch (e) { if (e.code !== 'ENOENT') warnings.push(`receita de ${g.title}: ${e.message}`); }
    if (!g.exe || isInsideDir(g.exe, g.dir)) return;
    try { g.outside = await readOutside(g.exe); }
    catch (e) { warnings.push(`pasta de ${g.title}: ${e.message}`); }
  }));
  return warnings;
}

// o que falta para compilar: arquivos obrigatórios sem caminho. Com keeps_copy e já construído, só o que foi recusado.
function missingInputs(game, own = {}) {
  const r = game.recipe;
  if (!r) return [];
  const kept = r.keeps && (game.setUp || (game.outside && game.outside.kind));
  // '' = o compilador recusou esse arquivo: pede outro, mesmo com o do RecompLauncher no lugar
  return r.inputs.filter(i => own[i.id] === '' || (!kept && !i.optional && !i.ok && !own[i.id]));
}

// A linha de comando da receita. `entry`: { setupInputs, prepareOpts, setUp, outside }.
function resolvePrepareCommand(manifest, entry, installDir, existsSyncFn = fs.existsSync) {
  if (!hasPrepare(manifest)) return { ok: false, reason: 'no_prepare' };
  if (!installDir) return { ok: false, reason: 'no_dir' };
  const prep = manifest.prepare, baseDir = path.resolve(String(installDir)), dataDir = path.join(baseDir, 'recompdata');
  const e = entry || {}, outside = e.outside && e.outside.kind ? e.outside : null;

  // o primeiro programa Windows que existe dentro da pasta do jogo
  let program = '';
  for (const cand of strs(prep.program)) {
    const rel = cand.trim();
    if (!rel || !/\.(exe|bat|cmd)$/i.test(rel) || path.isAbsolute(rel)) continue;
    const full = path.resolve(baseDir, rel);
    if (isInsideDir(full, baseDir) && existsSyncFn(full)) { program = full; break; }
  }
  if (!program) return { ok: false, reason: 'no_program' };

  const given = e.setupInputs && typeof e.setupInputs === 'object' ? e.setupInputs : {};
  const inputs = new Map(recipeInputs(manifest).map(i => [i.id, i]));
  const kept = !!prep.keeps_copy && !!(e.setUp || outside);
  const missing = new Set(), unknown = new Set();
  let toDest = false;
  const pathOf = id => { const v = given[id] ? String(given[id]).trim() : ''; return v && existsSyncFn(v) ? v : ''; };

  // texto pronto, ou null quando ele leva um arquivo que fica de fora
  const expand = raw => {
    const absent = inputsIn(raw).filter(id => !pathOf(id));
    if (absent.length) {
      if (!kept && absent.some(id => !(inputs.get(id) || {}).optional)) absent.forEach(id => missing.add(id));
      return null;
    }
    // o jogo de fora do pacote é construído na pasta de onde ele abre
    const src = outside ? String(raw).replace(/^(--?[\w-]+=)?\{install\}[\\/]game$/, (_m, o) => { toDest = true; return (o || '') + outside.dest; }) : String(raw);
    for (const m of src.matchAll(/\{([a-z][a-zA-Z0-9_:<>-]*)\}/g)) if (!/^(install|data|game|input:.+)$/.test(m[1])) unknown.add(m[1]);
    const out = src.replace(/\{install\}/g, () => baseDir).replace(/\{data\}/g, () => dataDir).replace(INPUT_RE, (_m, id) => pathOf(id || 'game'));
    return /^\{(install|data)\}/.test(src) ? path.normalize(out) : out;
  };
  const args = [];
  const add = list => {
    for (const raw of list) {
      const v = expand(raw);
      if (v !== null) { args.push(v); continue; }
      // "--game {input:game}" em duas partes: sem o arquivo, o nome da opção também sai
      const only = /^\{(?:input:)?([^}]+)\}$/.exec(raw);
      if (only && args.length && args[args.length - 1].replace(/^--?/, '') === only[1]) args.pop();
    }
  };
  add(strs(prep.args));
  const saved = e.prepareOpts && typeof e.prepareOpts === 'object' ? e.prepareOpts : {};
  for (const opt of Array.isArray(prep.options) ? prep.options : []) {
    if (!opt || !opt.id || !Array.isArray(opt.args) || (Array.isArray(opt.os) && !opt.os.includes('windows'))) continue;
    // sem escolha salva: ligada, menos com licença a aceitar ou feita para uma placa de vídeo que ninguém confirmou
    const on = Object.prototype.hasOwnProperty.call(saved, opt.id) ? saved[opt.id] : !opt.license && !opt.gpu && opt.default !== false;
    // a opção é um extra: sem o arquivo dela, ela inteira fica de fora e o jogo compila assim mesmo
    if (on && strs(opt.args).every(a => inputsIn(a).every(pathOf))) add(strs(opt.args));
  }
  const env = {};
  for (const [k, raw] of Object.entries(prep.env && typeof prep.env === 'object' ? prep.env : {})) {
    if (!ENV_NAME.test(k) || ENV_BLOCKED.test(k) || typeof raw !== 'string') continue;
    const v = expand(raw);
    if (v !== null) env[k] = v;
  }

  if (missing.size) return { ok: false, reason: 'missing_input', missing: [...missing] };
  if (unknown.size) return { ok: false, reason: 'unknown_token', unknown: [...unknown] };
  if (outside && !toDest) return { ok: false, reason: 'no_dest' }; // construiria em outra pasta e diria que deu certo
  return {
    ok: true, program, args, env, cwd: baseDir,
    isBat: /\.(bat|cmd)$/i.test(program),
    // em prioridade baixa uma compilação de 35 min pode passar de uma hora: o prazo da receita ganha folga
    timeoutSec: Math.max(60, Math.min(6 * 3600, 3 * Number(prep.timeout) || 4 * 3600))
  };
}

module.exports = { addRecipes, builtProgram, readManifest, readOutside, recipeInputs, missingInputs, resolvePrepareCommand, isInsideDir };
