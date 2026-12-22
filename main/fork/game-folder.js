'use strict';
// [FORK] "Abrir pasta local do jogo" (menu de contexto e página do jogo): acha o que o Explorer deve mostrar.
// O que vem da tela é só id, sistema e arquivo: o arquivo só vale dentro das pastas do console nas Configurações,
// e a pasta de jogo de PC sai das listas do próprio app (lojas, Jogos Locais, recompilações, Steam).
const path = require('path');
const fsx = require('./util/fsx');
const { isInside } = require('./util/safe-path');

/** { select: arquivo a destacar } ou { open: pasta a abrir }; null quando o jogo não tem pasta neste PC. */
async function findGameFolder({ id = '', systemId = '', file = '' } = {}, { byId = () => null, getInstallDir = async () => '', getCfg = () => null } = {}) {
  const g = id ? byId(id) : null;
  if (g && g.exe && (await fsx.isFile(g.exe))) return { select: g.exe };
  if (g && g.dir && (await fsx.isDir(g.dir))) return { open: g.dir };
  const dir = id ? await getInstallDir(id) : '';
  if (dir && (await fsx.isDir(dir))) return { open: dir };

  const systems = (getCfg() || {}).systems || {};
  const sys = Object.prototype.hasOwnProperty.call(systems, systemId) ? systems[systemId] : null;
  if (!sys) return null;
  const roots = [sys.romDir, ...(Array.isArray(sys.romDirs) ? sys.romDirs : [])].filter(Boolean).map(d => path.resolve(String(d)));
  // o jogo pode estar na segunda pasta do console: procura em todas antes de abrir só a pasta geral
  if (file) for (const root of roots) {
    const cand = path.resolve(root, file);
    if (isInside(cand, root) && (await fsx.exists(cand))) return { select: cand };
  }
  for (const root of roots) if (await fsx.isDir(root)) return { open: root };
  return null;
}

module.exports = { findGameFolder };
