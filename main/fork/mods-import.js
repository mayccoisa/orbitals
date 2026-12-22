'use strict';
// [FORK] Importa os mods que a pessoa já tem num gerenciador (docs/MODS-NUVEM-PLAN.md, fatia 3): r2modman, Thunderstore Mod
// Manager, Gale e Vortex. Só copia: nada é escrito, renomeado ou apagado na pasta do gerenciador.
// Formatos conferidos no código aberto de cada um (r2modmanPlus, gale, Vortex) em 21/12/2026:
//   r2modman/TMM  <dados>\<Jogo>\profiles\<Perfil>\{mods.yml, winhttp.dll, doorstop_config.ini, BepInEx\...}
//   Gale          <dados>\<jogo>\profiles\<Perfil>\ (lista em data.sqlite3; aqui vale a pasta)
//   mod desligado: todo arquivo do pacote ganha .old no fim
//   Vortex        <dados>\<jogo>\mods\<mod>\ e o vortex.deployment[.<tipo>].json, que diz para onde cada arquivo foi. O
//                 Vortex de hoje deixa esse registro na pasta de destino, dentro do jogo (conferido no uso real em 22/12/2026)
//   Pasta do jogo o que já está instalado em BepInEx\ e Mods\, venha de onde vier. Aqui o Orbitals adota: guarda uma cópia
//                 e passa a cuidar dos arquivos onde estão, sem escrever nada na pasta do jogo
const fsp = require('fs/promises');
const path = require('path');
const { t } = require('./i18n');
const fsx = require('./util/fsx');
const { titleKey } = require('./util/game-identity');
const { isInside } = require('./util/safe-path');
const { MAX_MOD_FILES, MAX_MOD_BYTES } = require('./mods');
const { sha256, isSafePathSet, hashFile, contentId, describeMod } = require('./util/mod-package');
const { createProgress, defaultFreeSpace } = require('./mods-cloud');

const MAX_FOLDERS = 40;
const DISK_MARGIN = 256 * 1024 * 1024;
const MANAGERS = { r2modman: 'r2modman', thunderstore: 'Thunderstore Mod Manager', gale: 'Gale', vortex: 'Vortex', get jogo() { return t('Já instalados'); } };
// o que o BepInEx precisa na raiz do jogo; o resto da raiz do perfil é do gerenciador
const ROOT_FILES = new Set(['winhttp.dll', 'version.dll', 'doorstop_config.ini', '.doorstop_version']);
const ROOT_DIRS = new Set(['bepinex', 'doorstop_libs', 'dotnet', 'corlibs', 'unstripped_corlib']);
// gerado a cada partida dentro de BepInEx
const BEPINEX_JUNK = new Set(['cache', 'dumpedassemblies', 'interop', 'unity-libs', 'unhollowed']);
const JUNK_FILE_RE = /(\.log(\.\d+)?|\.tmp|\.bak)$|^(thumbs\.db|desktop\.ini|\.ds_store)$/i;
// registro do Vortex, e o que os mods geram sozinhos em BepInEx/config (cache, cópia de segurança): cada aparelho refaz o seu
const VORTEX_FILE_RE = /\.vortex_backup$|^__folder_managed_by_vortex$|^vortex\.deployment\b/i;
const GENERATED_RE = /(^|[-_.])(cache|caches|backups?|staging)([-_.]|$)/i;
// onde o Vortex deixa o registro de implantação dentro do jogo
const REGISTRY_DIRS = ['', 'BepInEx', 'BepInEx/plugins', 'BepInEx/patchers', 'Mods'];
const LOADER_RE = /^bepinex(_?pack.*)?$/i;
const PRELOADERS = ['BepInEx.Preloader.dll', 'BepInEx.Unity.Mono.Preloader.dll', 'BepInEx.Unity.IL2CPP.dll', 'BepInEx.IL2CPP.dll'];

/**
 * mods.yml do r2modman: lista de objetos no formato que ele grava (chave com 2 espaços, versão aninhada com 4). Lê só nome,
 * versão e ligado; não é um leitor de YAML e ignora o que não reconhece.
 */
function parseModsYml(text) {
  const out = [];
  let cur = null;
  let section = '';
  const scalar = v => v.trim().replace(/^(['"])(.*)\1$/, '$2');
  for (const line of String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const top = /^(- | {2})([A-Za-z]\w*):(.*)$/.exec(line);
    if (top) {
      if (top[1] === '- ') { cur = { name: '', displayName: '', enabled: true, version: {} }; out.push(cur); }
      if (!cur) continue;
      section = top[2];
      if (section === 'name' || section === 'displayName') cur[section] = scalar(top[3]).slice(0, 200);
      else if (section === 'enabled') cur.enabled = scalar(top[3]).toLowerCase() !== 'false';
      continue;
    }
    const sub = /^ {4}(major|minor|patch):\s*(\d+)\s*$/.exec(line);
    if (sub && cur && section === 'versionNumber') cur.version[sub[1]] = Number(sub[2]);
  }
  return out.filter(m => m.name).map(m => ({
    pacote: m.name,
    nome: m.displayName || m.name.replace(/^[^-]+-/, ''),
    versao: Number.isFinite(m.version.major) ? [m.version.major, m.version.minor || 0, m.version.patch || 0].join('.') : '',
    ativo: m.enabled
  }));
}

/**
 * O gerenciador abre o jogo passando a pasta do perfil por argumento; aberto direto, vale o doorstop_config.ini. O padrão já
 * é relativo à pasta do jogo (BepInEx\core\...). Um caminho absoluto, que só existe no perfil, vira relativo aqui.
 */
function fixDoorstopConfig(text, profileDir, hasFile) {
  const relative = raw => {
    const v = raw.trim().replace(/^"(.*)"$/, '$1');
    if (!v || !path.win32.isAbsolute(v)) return v;
    return isInside(v, profileDir) ? path.relative(profileDir, v).replace(/\//g, '\\') : null;
  };
  let okTarget = false;
  const out = text.replace(/^([ \t]*)(enabled|target_?assembly|dll_?search_?path_?override|corlib_dir|coreclr_path)([ \t]*=[ \t]*)([^\r\n]*)/gim, (all, pad, key, eq, value) => {
    const k = key.toLowerCase();
    if (k === 'enabled') return value.trim().toLowerCase() === 'true' ? all : `${pad}${key}${eq}true`;
    let rel = relative(value);
    if (k.startsWith('target')) {
      if (!rel || !hasFile(rel.replace(/\\/g, '/'))) {
        const found = PRELOADERS.find(f => hasFile(`BepInEx/core/${f}`));
        rel = found ? `BepInEx\\core\\${found}` : null;
      }
      okTarget = !!rel;
    }
    if (rel === null) return k.startsWith('target') ? all : `${pad}${key}${eq}`;
    return rel === value.trim().replace(/^"(.*)"$/, '$1') ? all : `${pad}${key}${eq}${rel}`;
  });
  return { text: out, changed: out !== text, okTarget };
}

// Lista completa ou erro: pasta que não abre não pode virar mod faltando arquivo. Link simbólico fica de fora, a não ser com
// `links`: o Vortex implanta por link, e ali vale o arquivo apontado, desde que ele more numa das pastas dadas (um link para
// outro canto do disco subiria um arquivo pessoal para a nuvem). Link para pasta nunca é seguido.
async function listFiles(root, skip = () => false, { links = [] } = {}) {
  const out = [];
  const allowed = async file => {
    const real = await fsp.realpath(file).catch(() => '');
    return !!real && links.some(root => isInside(real, root)) && fsx.isFile(real);
  };
  const stack = [{ rel: '', depth: 0 }];
  while (stack.length) {
    const { rel, depth } = stack.pop();
    for (const e of await fsp.readdir(path.join(root, rel), { withFileTypes: true })) {
      const child = rel ? `${rel}/${e.name}` : e.name;
      if (skip(child, e)) continue;
      if (e.isDirectory()) { if (depth < 16) stack.push({ rel: child, depth: depth + 1 }); }
      else if (e.isFile() || (links.length && e.isSymbolicLink() && await allowed(path.join(root, child)))) {
        if (out.push(child) > MAX_MOD_FILES * 4) throw new Error(t('O perfil tem arquivos demais para importar.'));
      }
    }
  }
  return out.sort();
}

const subdirs = async dir => {
  try { return (await fsp.readdir(dir, { withFileTypes: true })).filter(e => e.isDirectory()).map(e => e.name).sort(); } catch { return []; }
};
const opaqueId = (manager, dir) => sha256(`${manager}\0${path.resolve(dir).toLowerCase()}`).slice(0, 24);

/** Perfil no molde do Thunderstore (r2modman, TMM e Gale). Cada mod: { pacote, nome, versao, ativo, tipo, arquivos: [{ src, rel, dados? }] }. */
async function readThunderstoreProfile(dir) {
  const yml = await fsp.readFile(path.join(dir, 'mods.yml'), 'utf8').catch(() => '');
  const packages = parseModsYml(yml);
  if (!(await fsx.isDir(path.join(dir, 'BepInEx')))) {
    return { suportado: false, motivo: t('Este perfil não usa BepInEx, e por enquanto só perfis com BepInEx podem ser importados.'), mods: packages.map(m => ({ ...m, arquivos: [] })), avisos: [] };
  }
  const files = await listFiles(dir, (rel, e) => {
    const parts = rel.toLowerCase().split('/');
    if (parts.length === 1) return e.isDirectory() ? !ROOT_DIRS.has(parts[0]) : !ROOT_FILES.has(parts[0].replace(/\.old$/, ''));
    if (parts.length === 2 && parts[0] === 'bepinex' && e.isDirectory() && BEPINEX_JUNK.has(parts[1])) return true;
    return !e.isDirectory() && JUNK_FILE_RE.test(e.name);
  });

  const byName = new Map(packages.map(m => [m.pacote.toLowerCase(), m]));
  const loaderInfo = packages.find(m => LOADER_RE.test(m.pacote.replace(/^[^-]+-/, '')));
  const loader = { pacote: 'BepInEx', nome: 'BepInEx', versao: loaderInfo ? loaderInfo.versao : '', ativo: loaderInfo ? loaderInfo.ativo : true, tipo: 'carregador', arquivos: [] };
  const config = { pacote: '#config', nome: t('Configurações dos mods'), versao: '', ativo: true, tipo: 'config', arquivos: [] };
  const loose = { pacote: '#avulsos', nome: t('Outros arquivos do perfil'), versao: '', ativo: true, tipo: 'mod', arquivos: [] };
  const groups = new Map();
  for (const rel of files) {
    const parts = rel.split('/');
    const sub = parts[0].toLowerCase() === 'bepinex' && parts.length > 2 ? parts[1].toLowerCase() : '';
    const folder = parts.length > 3 ? parts[2] : '';
    const known = folder && byName.get(folder.toLowerCase());
    let target;
    if (sub === 'config') target = config;
    else if (known && known !== loaderInfo) target = known;
    else if (known || parts[0].toLowerCase() !== 'bepinex' || sub === 'core') target = loader;
    else if (folder && ['plugins', 'patchers', 'monomod'].includes(sub)) target = { pacote: folder, nome: folder.replace(/^[^-]+-/, ''), versao: '', solto: true };
    else target = loose;
    const key = target.pacote.toLowerCase();
    if (!groups.has(key)) groups.set(key, { tipo: 'mod', ativo: true, ...target, arquivos: [] });
    groups.get(key).arquivos.push({ src: path.join(dir, rel), rel });
  }

  const finish = async m => {
    // pasta que não está no mods.yml (Gale, ou mod posto à mão): a versão vem do manifest.json e o ligado, do .old
    if (m.solto) {
      const manifest = m.arquivos.find(a => /^BepInEx\/[^/]+\/[^/]+\/manifest\.json(\.old)?$/i.test(a.rel));
      const info = manifest ? await fsx.readJson(manifest.src, null) : null;
      if (info && typeof info.version_number === 'string') m.versao = info.version_number.slice(0, 40);
      m.ativo = !m.arquivos.every(a => /\.old$/i.test(a.rel));
      delete m.solto;
    }
    if (m.tipo === 'carregador' && !loaderInfo) m.ativo = !m.arquivos.every(a => /\.old$/i.test(a.rel));
    if (!m.ativo) m.arquivos = m.arquivos.map(a => ({ ...a, rel: a.rel.replace(/\.old$/i, '') }));
    return m;
  };
  const rank = m => (m.tipo === 'carregador' ? 0 : m.tipo === 'config' ? 3 : m.pacote === '#avulsos' ? 2 : 1);
  const listed = packages.filter(m => m !== loaderInfo).map(m => m.pacote.toLowerCase());
  const position = m => { const i = listed.indexOf(m.pacote.toLowerCase()); return i < 0 ? listed.length : i; };
  const mods = [];
  for (const m of groups.values()) mods.push(await finish(m));
  mods.sort((a, b) => rank(a) - rank(b) || position(a) - position(b) || a.nome.localeCompare(b.nome, 'pt-BR'));

  const avisos = [];
  const core = mods.find(m => m.tipo === 'carregador');
  const ini = core && core.arquivos.find(a => a.rel.toLowerCase() === 'doorstop_config.ini');
  const all = new Set(core ? core.arquivos.map(a => a.rel.toLowerCase()) : []);
  if (ini) {
    const fixed = fixDoorstopConfig(await fsp.readFile(ini.src, 'utf8'), dir, rel => all.has(rel.toLowerCase()));
    if (fixed.changed) ini.dados = Buffer.from(fixed.text, 'utf8');
    if (!fixed.okTarget) avisos.push(t('O BepInEx deste perfil parece incompleto: sem ele os mods não carregam. Reinstale o BepInEx no gerenciador e importe de novo.'));
  }
  if (!ini || !all.has('winhttp.dll')) avisos.push(t('Este perfil não tem o carregador do BepInEx (winhttp.dll). Instale o BepInEx no gerenciador e importe de novo para os mods funcionarem.'));
  return { suportado: true, motivo: '', mods, avisos };
}

const samePath = (a, b) => typeof a === 'string' && path.isAbsolute(a) && path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
async function vortexRegistries(dir) {
  const names = (await fsp.readdir(dir).catch(() => [])).filter(n => /^vortex\.deployment\.(.+\.)?json$/i.test(n));
  // o registro vem com o mod: caminho de rede faria o Windows se apresentar a um servidor desconhecido só de olhar a pasta
  return (await Promise.all(names.map(n => fsx.readJson(path.join(dir, n), null)))).filter(r => r && !/^[\\/]{2}/.test(String(r.stagingPath || '')));
}
const gameRegistries = async gameDir => (await Promise.all(REGISTRY_DIRS.map(sub => vortexRegistries(path.join(gameDir, sub))))).flat();

/** Pastas de mods do Vortex que os registros do jogo apontam e a marca dele confirma. */
async function vortexStagings(gameDir) {
  const dirs = new Set((await gameRegistries(gameDir)).map(r => r.stagingPath).filter(d => typeof d === 'string' && path.isAbsolute(d)));
  const ok = [];
  for (const dir of dirs) if (await fsx.isFile(path.join(dir, '__vortex_staging_folder'))) ok.push(dir);
  return ok;
}

/**
 * O que já está instalado na pasta do jogo. Cada pasta ou arquivo solto de plugins, patchers e Mods é um mod; o carregador e
 * as configurações formam os outros dois. `taken` são os arquivos que o Orbitals já pôs ali por outro mod.
 */
async function readInstalled(gameDir, taken) {
  const links = await Promise.all([gameDir, ...await vortexStagings(gameDir)].map(d => fsp.realpath(d)));
  // sem o BepInEx instalado, uma version.dll na raiz é do próprio jogo
  const hasCore = (await fsp.readdir(path.join(gameDir, 'BepInEx', 'core')).catch(() => [])).some(n => /\.dll$/i.test(n));
  const files = await listFiles(gameDir, (rel, e) => {
    const parts = rel.toLowerCase().split('/');
    const name = parts[parts.length - 1];
    if (VORTEX_FILE_RE.test(name) || (!e.isDirectory() && taken.has(rel.toLowerCase()))) return true;
    if (parts.length === 1) return e.isDirectory() ? !ROOT_DIRS.has(name) && name !== 'mods' : !hasCore || !ROOT_FILES.has(name);
    if (parts.length === 2 && parts[0] === 'bepinex' && e.isDirectory() && BEPINEX_JUNK.has(name)) return true;
    if (parts.length > 2 && parts[1] === 'config' && GENERATED_RE.test(name)) return true;
    return !e.isDirectory() && JUNK_FILE_RE.test(e.name);
  }, { links });

  const groups = new Map();
  const put = (key, info, rel) => {
    if (!groups.has(key)) groups.set(key, { pacote: key, versao: '', ativo: true, tipo: 'mod', ...info, arquivos: [] });
    groups.get(key).arquivos.push({ src: path.join(gameDir, rel), rel });
  };
  const loose = []; // arquivo solto que não é DLL: vai com o mod de mesmo começo de nome
  for (const rel of files) {
    const parts = rel.split('/');
    const top = parts[0].toLowerCase();
    const sub = top === 'bepinex' && parts.length > 2 ? parts[1].toLowerCase() : '';
    const inside = top === 'mods' ? 1 : ['plugins', 'patchers', 'monomod'].includes(sub) ? 2 : 0;
    if (sub === 'config') put('#config', { nome: t('Configurações dos mods'), tipo: 'config' }, rel);
    else if (inside && parts.length > inside + 1) put(parts[inside].toLowerCase(), { nome: parts[inside] }, rel);
    else if (inside && /\.dll$/i.test(parts[inside])) put(parts[inside].slice(0, -4).toLowerCase(), { nome: parts[inside].slice(0, -4) }, rel);
    else if (inside) loose.push({ rel, name: parts[inside].toLowerCase() });
    else if (top !== 'bepinex' || sub === 'core') put('#bepinex', { nome: 'BepInEx', tipo: 'carregador' }, rel);
    else put('#avulsos', { nome: t('Outros arquivos dos mods') }, rel);
  }
  for (const { rel, name } of loose) {
    const owner = [...groups.keys()].filter(k => !k.startsWith('#') && name.startsWith(k)).sort((a, b) => b.length - a.length)[0];
    put(owner || '#avulsos', { nome: t('Outros arquivos dos mods') }, rel);
  }

  // nome e versão que o próprio mod declara: manifest.json (Thunderstore) ou mod.json
  await fsx.mapLimit([...groups.values()].filter(m => m.tipo === 'mod'), 4, async m => {
    const card = m.arquivos.find(a => /^(BepInEx\/[^/]+|Mods)\/[^/]+\/(manifest|mod)\.json$/i.test(a.rel));
    const info = card ? await fsx.readJson(card.src, null) : null;
    if (!info) return;
    const version = info.version_number || info.version;
    if (typeof info.name === 'string' && info.name.trim()) m.nome = info.name.trim().slice(0, 70);
    if (typeof version === 'string') m.versao = version.slice(0, 40);
  });
  const rank = m => (m.tipo === 'carregador' ? 0 : m.tipo === 'config' ? 3 : m.pacote === '#avulsos' ? 2 : 1);
  const mods = [...groups.values()].sort((a, b) => rank(a) - rank(b) || a.nome.localeCompare(b.nome, 'pt-BR'));
  return { suportado: true, motivo: '', mods, avisos: [] };
}

/** Vortex: o destino de cada mod sai do registro de implantação que ele mesmo grava. Sem registro, não adivinha. */
async function readVortexStaging(dir, gameDir) {
  const names = (await subdirs(dir)).filter(n => !n.startsWith('__'));
  const label = folder => {
    const m = /^(.+?)-(\d+)-(.+?)(?:-(\d{9,}))?$/.exec(folder); // "Nome-32-1-2-0-1694000000", o nome do arquivo no Nexus
    return m && m[4] ? { nome: m[1], versao: m[3].replace(/-/g, '.') } : { nome: folder, versao: '' };
  };
  const unknown = motivo => ({ suportado: false, motivo, avisos: [], mods: names.map(n => ({ pacote: n, ...label(n), ativo: false, tipo: 'mod', arquivos: [] })) });
  if (!gameDir) return unknown(t('Escolha a pasta do jogo primeiro: é por ela que dá para saber onde o Vortex coloca cada mod.'));

  const bases = new Map(); // pasta do mod -> destinos relativos à pasta do jogo
  for (const reg of [...await vortexRegistries(dir), ...(await gameRegistries(gameDir)).filter(r => samePath(r.stagingPath, dir))]) {
    if (!reg || !Array.isArray(reg.files) || typeof reg.targetPath !== 'string' || !path.isAbsolute(reg.targetPath)) continue;
    const base = path.relative(gameDir, reg.targetPath).replace(/\\/g, '/');
    if (base.startsWith('..') || path.isAbsolute(base)) continue;
    for (const f of reg.files) {
      if (!f || typeof f.source !== 'string') continue;
      const key = f.source.toLowerCase();
      if (!bases.has(key)) bases.set(key, new Set());
      bases.get(key).add([base, typeof f.target === 'string' ? f.target.replace(/\\/g, '/') : ''].filter(Boolean).join('/'));
    }
  }
  if (!bases.size) return unknown(t('O Vortex não tem mods implantados neste jogo, então não dá para saber onde cada arquivo iria. Clique em Implantar mods no Vortex e procure de novo.'));

  const mods = [];
  for (const name of names) {
    const dest = bases.get(name.toLowerCase());
    const info = { pacote: name, ...label(name), ativo: !!dest, tipo: 'mod', arquivos: [] };
    if (!dest || dest.size !== 1) {
      info.motivo = t('Desligado no Vortex: não dá para saber onde os arquivos iriam. Ligue e implante no Vortex para importar.');
    } else {
      const [base] = dest;
      info.arquivos = (await listFiles(path.join(dir, name), (rel, e) => !e.isDirectory() && JUNK_FILE_RE.test(e.name)))
        .map(rel => ({ src: path.join(dir, name, rel), rel: base ? `${base}/${rel}` : rel }));
    }
    mods.push(info);
  }
  return { suportado: true, motivo: '', mods, avisos: [] };
}

function createModsImport({
  mods,
  getTitle,
  appData = process.env.APPDATA || '',
  dataDir = '',
  openDialog = null,
  getWin = null,
  freeSpace = defaultFreeSpace,
  emit = () => {},
  log = () => {},
  now = Date.now
}) {
  const core = mods.internals;
  const aborts = new Map();
  const logf = (...a) => { try { log('[fork:mods-import]', ...a); } catch (e) { void e; } };

  // Pastas que a pessoa escolheu à mão, cada uma ligada ao jogo em que foi escolhida. Só leitura, sempre.
  const configFile = dataDir ? path.join(dataDir, 'mods-import.json') : '';
  async function chosenFolders() {
    const c = configFile ? await fsx.readJson(configFile, null) : null;
    return (c && Array.isArray(c.pastas) ? c.pastas : []).filter(x => x && typeof x.jogo === 'string' && typeof x.dir === 'string' && path.isAbsolute(x.dir)).slice(-MAX_FOLDERS);
  }

  // Aceita a pasta de dados do gerenciador, a do jogo, a `profiles`, a de um perfil ou a de mods do Vortex.
  async function profilesIn(dir, key) {
    const isProfiles = d => path.basename(d).toLowerCase() === 'profiles';
    const profilesOf = async d => (await subdirs(d)).map(nome => ({ nome, dir: path.join(d, nome) }));
    const vortexMods = d => fsx.isFile(path.join(d, '__vortex_staging_folder'));
    const vortex = d => [{ gerenciador: 'vortex', nome: 'Vortex', dir: d }];
    const found = async () => {
      if (await vortexMods(dir)) return vortex(dir);
      if (await vortexMods(path.join(dir, 'mods'))) return vortex(path.join(dir, 'mods'));
      if (isProfiles(dir)) return profilesOf(dir);
      if (isProfiles(path.dirname(dir)) || await fsx.isFile(path.join(dir, 'mods.yml'))) return [{ nome: path.basename(dir), dir }];
      if (await fsx.isDir(path.join(dir, 'profiles'))) return profilesOf(path.join(dir, 'profiles'));
      const out = [];
      for (const game of await subdirs(dir)) {
        if (titleKey(game) !== key) continue;
        out.push(...await profilesOf(path.join(dir, game, 'profiles')));
        if (await vortexMods(path.join(dir, game, 'mods'))) out.push(...vortex(path.join(dir, game, 'mods')));
      }
      return out;
    };
    const guess = /thunderstore/i.test(dir) ? 'thunderstore' : /gale/i.test(dir) ? 'gale' : 'r2modman';
    return (await found()).map(x => ({ gerenciador: guess, ...x }));
  }

  // Pastas de dados: as padrão, mais a personalizada quando o próprio gerenciador a deixa escrita em arquivo legível.
  async function findCandidates(key, gameDir) {
    const roots = [];
    if (appData) {
      roots.push(['r2modman', path.join(appData, 'r2modmanPlus-local')]);
      roots.push(['thunderstore', path.join(appData, 'Thunderstore Mod Manager', 'DataFolder')]);
      const gale = path.join(appData, 'com.kesomannen.gale');
      roots.push(['gale', gale]);
      // Gale antigo guardava a preferência em prefs.json (o atual usa um banco, que não é lido aqui)
      const prefs = await fsx.readJson(path.join(gale, 'prefs.json'), null);
      const custom = prefs && (prefs.dataDir || prefs.data_dir);
      if (typeof custom === 'string' && path.isAbsolute(custom)) roots.push(['gale', custom]);
    }
    const found = new Map();
    const dirs = new Set(); // a pasta escolhida à mão pode ser uma das padrão
    const add = (gerenciador, nome, dir) => {
      const same = path.resolve(dir).toLowerCase();
      if (dirs.has(same)) return;
      dirs.add(same);
      const id = opaqueId(gerenciador, dir);
      found.set(id, { id, gerenciador, nome, dir });
    };
    for (const [manager, root] of roots) {
      for (const game of await subdirs(root)) {
        if (titleKey(game) !== key) continue;
        for (const profile of await subdirs(path.join(root, game, 'profiles'))) add(manager, profile, path.join(root, game, 'profiles', profile));
      }
    }
    if (appData) {
      for (const game of await subdirs(path.join(appData, 'Vortex'))) {
        const staging = path.join(appData, 'Vortex', game, 'mods');
        if (titleKey(game) === key && await fsx.isDir(staging)) add('vortex', 'Vortex', staging);
      }
    }
    // pasta de mods do Vortex em outro disco: o registro na pasta do jogo aponta para ela, e a marca do Vortex confirma
    if (gameDir) {
      for (const staging of await vortexStagings(gameDir)) add('vortex', 'Vortex', staging);
    }
    for (const x of await chosenFolders()) {
      if (x.jogo === key) for (const p of await profilesIn(x.dir, key)) add(p.gerenciador, p.nome, p.dir);
    }
    // por último: o que está na pasta do jogo e o Orbitals ainda não cuida
    if (gameDir && (await fsx.isDir(path.join(gameDir, 'BepInEx')) || await fsx.isDir(path.join(gameDir, 'Mods')))) add('jogo', t('Mods na pasta do jogo'), gameDir);
    return [...found.values()];
  }

  // Arquivos da pasta do jogo que vieram de outro mod do Orbitals. Os já adotados daqui contam de novo, para levar atualização.
  async function takenFiles(id, c) {
    const { deployed, mods: list } = await core.readState(id);
    const mine = new Set(list.filter(m => m.importado && String(m.importado.chave).startsWith(`${c.id}|`)).map(m => m.id));
    return new Set(Object.entries(deployed).filter(([, d]) => d && !mine.has(d.modId)).map(([rel]) => rel.toLowerCase()));
  }
  async function readCandidate(c, gameDir, id) {
    if (c.gerenciador === 'jogo') return readInstalled(c.dir, await takenFiles(id, c));
    return c.gerenciador === 'vortex' ? readVortexStaging(c.dir, gameDir) : readThunderstoreProfile(c.dir);
  }

  async function context(gameId) {
    const id = String(gameId || '').trim();
    const title = String((await getTitle(id)) || '').trim();
    const key = titleKey(title);
    if (!key) throw new Error(t('Jogo não encontrado na biblioteca.'));
    const gameDir = await core.gameDir(id);
    return { id, title, key, gameDir, candidates: await findCandidates(key, gameDir) };
  }

  // BepInEx na pasta do jogo que não foi o Orbitals que pôs: ativar troca esses arquivos, com backup
  async function foreignLoader(id, gameDir) {
    if (!gameDir) return false;
    const { deployed } = await core.readState(id);
    const ours = new Set(Object.keys(deployed).map(r => r.toLowerCase()));
    for (const rel of ['winhttp.dll', 'doorstop_config.ini', ...PRELOADERS.map(f => `BepInEx/core/${f}`)]) {
      if (!ours.has(rel.toLowerCase()) && await fsx.isFile(path.join(gameDir, rel))) return true;
    }
    return false;
  }

  async function scan({ gameId } = {}) {
    const { id, title, gameDir, candidates } = await context(gameId);
    const perfis = await fsx.mapLimit(candidates, 2, async c => {
      const head = { id: c.id, gerenciador: c.gerenciador, gerenciadorNome: MANAGERS[c.gerenciador], nome: c.nome };
      try {
        const r = await readCandidate(c, gameDir, id);
        return {
          ...head, suportado: r.suportado, motivo: r.motivo, avisos: r.avisos,
          mods: r.mods.map(m => ({ nome: m.nome, versao: m.versao, ativo: m.ativo, tipo: m.tipo || 'mod', arquivos: m.arquivos.length, motivo: m.motivo || '' }))
        };
      } catch (e) {
        logf('perfil ilegível:', c.gerenciador, e.message);
        return { ...head, suportado: false, motivo: t('Não foi possível ler este perfil. Feche o gerenciador e tente de novo.'), avisos: [], mods: [] };
      }
    });
    const uteis = perfis.filter(p => p.gerenciador !== 'jogo' || p.mods.length || !p.suportado);
    const troca = uteis.some(p => p.suportado && p.gerenciador !== 'jogo'); // adotar não troca o BepInEx de lá
    return { ok: true, gameId: id, titulo: title, temPastaDoJogo: !!gameDir, jogoJaTemBepInEx: troca && await foreignLoader(id, gameDir), perfis: uteis };
  }

  // O caminho nasce no diálogo do sistema, aqui no processo principal: a tela só pede para abrir.
  async function pickRoot({ gameId } = {}) {
    await core.assertOwner();
    const { id, key } = await context(gameId);
    if (typeof openDialog !== 'function') throw new Error(t('Seletor de pastas indisponível.'));
    const win = typeof getWin === 'function' ? getWin() : null;
    const r = await openDialog(win || undefined, { title: t('Escolha a pasta do gerenciador de mods'), properties: ['openDirectory'] });
    if (!r || r.canceled || !Array.isArray(r.filePaths) || !r.filePaths[0]) return { ok: false, canceled: true };
    const dir = path.resolve(r.filePaths[0]);
    if (!(await fsx.isDir(dir)) || !(await profilesIn(dir, key)).length) {
      throw new Error(t('Nenhum perfil deste jogo nessa pasta. Escolha a pasta de dados do gerenciador, a do jogo ou a de um perfil.'));
    }
    if (configFile) {
      const same = x => x.jogo === key && path.resolve(x.dir).toLowerCase() === dir.toLowerCase();
      const pastas = [...(await chosenFolders()).filter(x => !same(x)), { jogo: key, dir }].slice(-MAX_FOLDERS);
      await fsx.writeJsonAtomic(configFile, { pastas }, true);
    }
    return scan({ gameId: id });
  }

  async function run({ gameId, perfis = [] } = {}) {
    const wanted = new Set((Array.isArray(perfis) ? perfis : []).map(String));
    const { id, gameDir, candidates } = await context(gameId);
    const chosen = candidates.filter(c => wanted.has(c.id));
    if (!chosen.length) throw new Error(t('Perfil não encontrado. Procure de novo e escolha um perfil da lista.'));
    // são os mesmos arquivos vistos de dois lados: juntos entrariam em dobro, um por cima do outro
    if (chosen.length > 1 && chosen.some(c => c.gerenciador === 'jogo')) throw new Error(t('Importe "Mods na pasta do jogo" sozinho: os outros perfis podem trazer os mesmos mods.'));
    return core.runOperation(id, 'importar', async p => {
      const ac = new AbortController();
      const { signal } = ac;
      aborts.set(id, ac);
      const progress = createProgress(emit, id, now);
      const tmp = path.join(p.modsDir, `.tmp-op-${core.newModId()}`);
      try {
        const avisos = [];
        const ignorados = [];
        const plan = [];
        const saved = await core.readState(id);
        for (const c of chosen) {
          const r = await readCandidate(c, gameDir, id);
          if (!r.suportado) { ignorados.push({ nome: c.nome, motivo: r.motivo }); continue; }
          avisos.push(...r.avisos);
          for (const m of r.mods) {
            if (!m.arquivos.length) ignorados.push({ nome: m.nome, motivo: m.motivo || t('Sem arquivos para copiar.') });
            else if (m.arquivos.length > MAX_MOD_FILES || !isSafePathSet(m.arquivos.map(a => a.rel))) ignorados.push({ nome: m.nome, motivo: t('Tem arquivos com nome repetido ou que o Windows não aceita.') });
            else plan.push({ ...m, chave: `${c.id}|${m.pacote.toLowerCase()}`, adota: c.gerenciador === 'jogo' });
          }
        }
        // atualizar um adotado troca a cópia dele: o arquivo que hoje outro mod cobre no jogo só existe na cópia antiga e vai junto
        for (const m of plan.filter(x => x.adota)) {
          const old = saved.mods.find(x => x.enabled && x.importado && x.importado.chave === m.chave);
          const has = new Set(m.arquivos.map(a => a.rel.toLowerCase()));
          for (const rel of (old && old.files) || []) {
            const d = saved.deployed[rel];
            if (d && d.modId !== old.id && !has.has(rel.toLowerCase())) m.arquivos.push({ src: path.join(p.modsDir, old.id, rel), rel });
          }
        }
        if (plan.some(m => !m.adota) && await foreignLoader(id, gameDir)) avisos.push(t('O jogo já tinha o BepInEx na pasta. Os arquivos dele foram guardados e voltam quando você desativar os mods.'));

        progress.start('lendo', plan.reduce((n, m) => n + m.arquivos.length, 0));
        for (const m of plan) {
          m.bytes = 0;
          const list = await fsx.mapLimit(m.arquivos, 4, async a => {
            signal.throwIfAborted();
            const size = a.dados ? a.dados.length : (await fsp.stat(a.src)).size;
            m.bytes += size;
            progress.add(1);
            return { caminho: a.rel, sha256: a.dados ? sha256(a.dados) : await hashFile(a.src, { signal }) };
          });
          if (m.bytes > MAX_MOD_BYTES) throw new Error(t('O mod {mod} é grande demais para importar.', { mod: m.nome }));
          m.id = contentId(list);
        }

        // O que já está no Orbitals: pela marca da importação ou, com a mesma lista de arquivos, pelo conteúdo
        const state = await core.readState(id);
        const relKey = rels => rels.slice().sort().join('\n');
        const existing = [];
        const wantedLists = new Set(plan.map(m => relKey(m.arquivos.map(a => a.rel))));
        for (const m of state.mods) {
          const files = Array.isArray(m.files) ? m.files : [];
          const mark = m.importado || {};
          let ids = [mark.id].filter(Boolean);
          if (wantedLists.has(relKey(files))) {
            const info = await describeMod(path.resolve(p.modsDir, m.id), files, { signal }).catch(e => { logf('mod local ilegível:', e.message); return null; });
            if (info) ids = [...ids, info.id];
          }
          existing.push({ modId: m.id, chave: mark.chave || '', ligado: !!m.enabled, ids });
        }

        const fresh = [];
        const enable = new Set();
        let jaExistiam = 0;
        for (const m of plan) {
          const same = existing.find(e => e.ids.includes(m.id)) || fresh.find(f => f.id === m.id);
          if (same) {
            jaExistiam += 1;
            if (m.ativo) enable.add(same.modId);
            continue;
          }
          // adotado desligado não está no jogo: o que apareceu lá é outra coisa, e a cópia guardada fica
          const old = existing.find(e => e.chave === m.chave && (e.ligado || !m.adota));
          if (old && m.tipo === 'config' && !m.adota) {
            // a cópia do Orbitals pode ter ajustes que a pessoa fez jogando: a config já importada não é trocada
            jaExistiam += 1;
            if (m.ativo) enable.add(old.modId);
            avisos.push(t('As configurações já importadas foram mantidas. Para trazer as do gerenciador, remova o mod Configurações dos mods e importe de novo.'));
            continue;
          }
          m.modId = core.newModId();
          m.troca = old ? old.modId : '';
          fresh.push(m);
          if (m.ativo && !m.adota) enable.add(m.modId);
        }

        const bytes = fresh.reduce((n, m) => n + m.bytes, 0);
        const need = bytes + DISK_MARGIN;
        const otherDrive = gameDir && path.parse(p.root).root.toLowerCase() !== path.parse(gameDir).root.toLowerCase();
        for (const dir of fresh.length ? [p.gameRoot, ...(otherDrive && fresh.some(m => !m.adota) ? [gameDir] : [])] : []) {
          if ((await freeSpace(dir)) < need) throw new Error(t('Falta espaço no disco {disco} para importar os mods: são necessários {gb} GB livres.', { disco: path.parse(dir).root, gb: (need / 1024 ** 3).toFixed(1).replace('.', ',') }));
        }

        progress.start('copiando', fresh.reduce((n, m) => n + m.arquivos.length, 0));
        for (const m of fresh) {
          const dir = path.join(tmp, m.modId);
          await fsp.mkdir(dir, { recursive: true });
          await fsx.mapLimit(m.arquivos, 6, async a => {
            signal.throwIfAborted();
            const dest = path.resolve(dir, a.rel);
            if (!isInside(dest, dir)) throw new Error(t('Caminho inválido no mod: {arquivo}', { arquivo: a.rel }));
            if (a.dados) {
              await fsp.mkdir(path.dirname(dest), { recursive: true });
              await fsp.writeFile(dest, a.dados, { flag: 'wx' });
            } else await fsx.copyVerified(a.src, dest);
            progress.add(1);
          });
        }
        signal.throwIfAborted();
        aborts.delete(id);

        progress.start('aplicando', 1);
        let publicState = await core.applyModSet(id, current => {
          const next = current.slice().sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
          const saem = [];
          for (const m of fresh) {
            const entry = {
              id: m.modId, name: (m.versao ? `${m.nome} ${m.versao}` : m.nome).slice(0, 80), enabled: !!m.adota, order: 0, addedAt: now(),
              files: m.arquivos.map(a => a.rel), importado: { chave: m.chave, id: m.id }, ...(m.adota ? { adotado: true } : {})
            };
            const at = m.troca ? next.findIndex(x => x.id === m.troca) : -1;
            if (at >= 0) { if (!m.adota) entry.enabled = !!next[at].enabled; next[at] = entry; saem.push(m.troca); } else next.push(entry);
          }
          next.forEach((m, i) => { m.order = i + 1; });
          return { mods: next, novas: fresh.map(m => ({ modId: m.modId, dir: path.join(tmp, m.modId) })), saem, adotados: fresh.filter(m => m.adota).map(m => m.modId) };
        });

        // entram desligados; o ligado do gerenciador vale numa única ativação, que volta inteira se falhar
        let erroAtivacao = '';
        const off = publicState.mods.filter(m => enable.has(m.id) && !m.enabled).length;
        if (off && gameDir) {
          try {
            publicState = await core.applyModSet(id, current => ({ mods: current.map(m => (enable.has(m.id) ? { ...m, enabled: true } : m)) }));
          } catch (e) {
            logf('ativação:', e.message);
            erroAtivacao = e.message;
          }
        }
        progress.add(1);
        const substituidos = fresh.filter(m => m.troca).length;
        logf('importado:', id, `${fresh.length - substituidos} novos, ${substituidos} atualizados, ${jaExistiam} já existiam`);
        return {
          ok: true, importados: fresh.length - substituidos, substituidos, jaExistiam,
          ativados: off && gameDir && !erroAtivacao ? off : 0, needsGameDir: !!off && !gameDir, erroAtivacao,
          avisos: [...new Set(avisos)], ignorados, state: publicState
        };
      } catch (e) {
        if (signal.aborted) return { ok: false, canceled: true };
        throw e;
      } finally {
        aborts.delete(id);
        await fsp.rm(tmp, { recursive: true, force: true }).catch(e => logf('limpeza temporária:', e.message));
        emit({ gameId: id, fase: 'fim', feito: 0, total: 0 });
      }
    });
  }

  function cancel({ gameId } = {}) {
    const ac = aborts.get(String(gameId || '').trim());
    if (ac) ac.abort();
    return { ok: !!ac };
  }

  return { scan, pickRoot, run, cancel };
}

module.exports = { createModsImport, parseModsYml, fixDoorstopConfig };
