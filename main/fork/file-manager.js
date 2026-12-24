'use strict';
// [FORK] Arquivos do Console (docs/APPS-CONSOLE-PLAN.md, fatia 2). Tudo assíncrono, uma operação de disco por vez.
// Regras: nada é apagado de vez (só Lixeira), nada é sobrescrito sem escolha, pasta do Windows e dado do Orbitals são
// só leitura. Cópia e extração são montadas ao lado do destino, com nome provisório, e só tomam o lugar no fim. O nome
// provisório nunca guarda o único exemplar: o que sobrar de um fechamento no meio pode ser limpo na próxima abertura.

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { Transform } = require('stream');
const { pipeline } = require('stream/promises');
const { t } = require('./i18n');
const fsx = require('./util/fsx');
const { isSameOrInside } = require('./util/safe-path');

const MAX_ENTRIES = 20000;
const MAX_PATHS = 500;
const KINDS = {
  image: 'jpg jpeg png gif webp bmp avif jfif tif tiff ico heic',
  video: 'mp4 mkv avi mov webm wmv m4v mpg mpeg ts flv 3gp',
  audio: 'mp3 flac wav ogg opus m4a aac wma mid midi',
  doc: 'pdf txt md log doc docx xls xlsx ppt pptx odt ods odp rtf csv epub cbz cbr srt ass vtt',
  archive: 'zip 7z rar tar gz bz2 xz',
  program: 'exe msi bat cmd com ps1 vbs vbe js jse wsf wsh hta scr lnk url reg jar cpl msc appx msix appinstaller pif'
};
const KIND_OF = new Map(Object.entries(KINDS).flatMap(([k, list]) => list.split(' ').map(e => [e, k])));
// abrem direto no programa padrão do Windows; todo o resto pede "Abrir assim mesmo"
const OPEN_KINDS = new Set(['image', 'video', 'audio', 'doc', 'archive']);
const HIDDEN = /^(desktop\.ini|thumbs\.db|ntuser.*|\$recycle\.bin|system volume information|recovery|\$winreagent|config\.msi|pagefile\.sys|swapfile\.sys|hiberfil\.sys|dumpstack\.log.*|\..*\.fkpart)$/i;
const SYSTEM_ENTRY = /^(\$recycle\.bin|system volume information)$/i;
const BAD_NAME = /[<>:"/\\|?*\u0000-\u001f]/;
const RESERVED = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$)(\..*)?$/i;

const PART = /^\.\d+-\d+\.fkpart$/;
const ZONE = ':Zone.Identifier'; // marca "veio da internet" do Windows: é ela que faz o SmartScreen e o Office avisarem

const extOf = name => { const m = /\.([^.\\/]+)$/.exec(String(name || '')); return m ? m[1].toLowerCase() : ''; };
const kindOf = (name, dir) => (dir ? 'folder' : KIND_OF.get(extOf(name)) || 'other');

/** '' quando o nome serve; senão, o motivo. */
function badName(name) {
  const n = String(name == null ? '' : name);
  if (!n.trim()) return t('Escreva um nome.');
  if (n.length > 200) return t('O nome é longo demais.');
  if (BAD_NAME.test(n)) return t('O nome não pode ter barra nem : * ? " < > |');
  if (/[. ]$/.test(n) || /^ /.test(n)) return t('O nome não pode começar com espaço nem terminar com ponto ou espaço.');
  if (RESERVED.test(n)) return t('Esse nome é reservado pelo Windows.');
  return '';
}

/** "foto.jpg" → "foto (2).jpg" na primeira numeração livre. */
function numbered(name, n, dir) {
  const ext = dir ? '' : path.extname(name);
  return `${name.slice(0, name.length - ext.length)} (${n})${ext}`;
}

/** Caminho vindo da tela: texto, completo, de um disco deste PC. Recusa rede, dispositivo e fluxo alternativo. */
function cleanPath(p, win = process.platform === 'win32') {
  const raw = typeof p === 'string' ? p : '';
  if (!raw || raw.length > 2000 || /[\u0000-\u001f]/.test(raw)) throw new Error(t('Caminho inválido.'));
  if (win ? (!/^[a-zA-Z]:[\\/]/.test(raw) || raw.indexOf(':', 2) >= 0) : !path.isAbsolute(raw)) throw new Error(t('Caminho inválido.'));
  return path.resolve(raw);
}

function human(e) {
  const code = e && e.code;
  if (code === 'ENOENT') return t('Não está mais lá. A pasta mudou ou o disco foi retirado.');
  if (code === 'EACCES' || code === 'EPERM') return t('O Windows não deixou. O item pode estar protegido ou aberto em outro programa.');
  if (code === 'EBUSY') return t('Está em uso por outro programa.');
  if (code === 'ENOSPC') return t('Não há espaço livre no disco.');
  return (e && e.message) || t('Não foi possível concluir.');
}
const isLocal = p => process.platform !== 'win32' || /^[a-zA-Z]:\\/.test(p); // disco mapeado resolve para \\servidor
const canceled = () => Object.assign(new Error(t('Cancelado.')), { code: 'CANCELED' });

function createFileManager({ dataDir, ownDirs = [], knownFolder = () => '', openPath, trashItem, makeThumb = null, extractZip = null,
  onProgress = () => {}, log = () => {}, env = process.env, protectedDirs = null, drives: driveList = null }) {
  const stateFile = path.join(dataDir, 'files.json');
  let job = null;
  let seq = 0;

  // ---- áreas só de leitura ----
  let areasP = null;
  const realOr = async p => { try { return await fsp.realpath(p); } catch { return path.resolve(p); } };
  function areas() {
    if (!areasP) {
      const system = protectedDirs || [env.SystemRoot || env.windir || (process.platform === 'win32' ? 'C:\\Windows' : '/usr'), env.ProgramFiles, env['ProgramFiles(x86)'], env.ProgramW6432, env.ProgramData,
        env.APPDATA && path.join(env.APPDATA, 'Microsoft'), env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Microsoft')]; // Iniciar com o Windows, perfis e credenciais
      const personal = ['home', 'desktop', 'documents', 'downloads', 'pictures', 'videos', 'music'].map(k => folder(k));
      areasP = Promise.all([
        Promise.all([...system, dataDir, ...ownDirs].filter(Boolean).map(realOr)),
        Promise.all([...personal, env.APPDATA, env.LOCALAPPDATA].filter(Boolean).map(realOr))
      ]).then(([locked, whole]) => ({ locked, whole }));
    }
    return areasP;
  }
  function folder(k) {
    try { return knownFolder(k) || ''; } catch (e) { log('[fork:files] pasta conhecida', k, e.message); return ''; }
  }
  const isLocked = async real => (await areas()).locked.some(a => isSameOrInside(real, a)) || real.split(/[\\/]/).some(s => SYSTEM_ENTRY.test(s));

  /** Pasta real, num disco deste PC. */
  async function realLocal(p) {
    const real = await fsp.realpath(p);
    if (!isLocal(real)) throw new Error(t('Pasta de rede: por aqui ela só pode ser vista.'));
    return real;
  }
  /** O item em si (um atalho de pasta não é seguido): pasta real de cima + nome. */
  async function entryOf(p) {
    const abs = cleanPath(p);
    const parent = path.dirname(abs);
    if (parent === abs) throw new Error(t('Escolha um item dentro do disco.'));
    return path.join(await realLocal(parent), path.basename(abs));
  }
  /** Item que pode ser renomeado, movido ou ir para a Lixeira. */
  async function changeable(p) {
    const target = await entryOf(p);
    const st = await fsp.lstat(target);
    const real = st.isSymbolicLink() ? target : await realLocal(target); // nome curto 8.3 e ponto no fim caem aqui
    const { locked, whole } = await areas();
    if (await isLocked(real)) throw new Error(t('Essa pasta é do Windows ou do Orbitals: aqui ela só pode ser vista.'));
    if ([...locked, ...whole].some(a => isSameOrInside(a, real))) throw new Error(t('Essa pasta é do Windows ou do Orbitals: aqui ela só pode ser vista.'));
    return { target: real, st };
  }
  async function writableDir(p) {
    const real = await realLocal(cleanPath(p));
    if (!(await fsp.stat(real)).isDirectory()) throw new Error(t('Escolha uma pasta.'));
    if (await isLocked(real)) throw new Error(t('Essa pasta é do Windows ou do Orbitals: aqui ela só pode ser vista.'));
    return real;
  }

  // ---- favoritos e recentes ----
  let stateP = null;
  let saving = Promise.resolve();
  const strList = v => (Array.isArray(v) ? v.filter(x => typeof x === 'string' && x) : []);
  function state() {
    if (!stateP) stateP = fsx.readJson(stateFile, {}).then(j => ({ favorites: strList(j && j.favorites).slice(0, 60), recents: strList(j && j.recents).slice(0, 12), parts: strList(j && j.parts).filter(p => PART.test(path.basename(p))).slice(-50) }));
    return stateP;
  }
  // Cópia ou extração interrompida (app fechado, luz): o provisório fica anotado e sai na próxima vez
  let sweptP = null;
  const sweep = () => sweptP || (sweptP = (async () => {
    const s = await state(), keep = [];
    if (!s.parts.length) return;
    for (const p of s.parts) {
      try { await fsp.access(path.dirname(p)); await fsp.rm(p, { recursive: true, force: true }); } catch (e) { keep.push(p); log('[fork:files] provisório antigo', e.message); } // disco fora do PC: tenta depois
    }
    s.parts = keep;
    await save(s);
  })().catch(e => log('[fork:files] provisórios', e.message)));
  function save(s) {
    saving = saving.then(() => fsx.writeJsonAtomic(stateFile, s)).catch(e => log('[fork:files] files.json', e.message));
    return saving;
  }
  async function favorite({ path: p, on }) {
    const abs = cleanPath(p);
    const s = await state();
    s.favorites = s.favorites.filter(x => x.toLowerCase() !== abs.toLowerCase());
    if (on) s.favorites = [...s.favorites, abs].slice(-60);
    await save(s);
    return { ok: true, favorites: s.favorites };
  }

  // ---- leitura ----
  async function describe(full, name) {
    let st = null, link = false;
    try {
      st = await fsp.lstat(full);
      if (st.isSymbolicLink()) { link = true; st = await fsp.stat(full); }
    } catch { return null; } // sem acesso ou atalho quebrado: não aparece
    const dir = st.isDirectory();
    if (!dir && !st.isFile()) return null;
    return { name, path: full, dir, link, kind: kindOf(name, dir), size: dir ? 0 : st.size, mtime: Math.round(st.mtimeMs) };
  }

  async function list({ dir }) {
    const abs = cleanPath(dir);
    try {
      const real = await fsp.realpath(abs);
      const names = (await fsp.readdir(abs)).filter(n => !HIDDEN.test(n));
      const entries = (await fsx.mapLimit(names.slice(0, MAX_ENTRIES), 24, n => describe(path.join(abs, n), n))).filter(Boolean);
      const parent = path.dirname(abs);
      return { ok: true, dir: abs, name: path.basename(abs) || abs, parent: parent === abs ? '' : parent, writable: isLocal(real) && !(await isLocked(real)), truncated: names.length > MAX_ENTRIES, entries };
    } catch (e) {
      return { ok: false, dir: abs, error: human(e) };
    }
  }

  const withTimeout = (p, ms) => { let h; return Promise.race([p, new Promise(r => { h = setTimeout(() => r(null), ms); })]).finally(() => clearTimeout(h)); };
  async function driveInfo(root) {
    try {
      const s = await withTimeout(fsp.statfs(root), 2500);
      return s && s.blocks ? { path: root, name: root.replace(/[\\/]$/, '') || root, total: s.blocks * s.bsize, free: s.bavail * s.bsize } : null;
    } catch { return null; } // letra sem disco
  }
  async function places() {
    const roots = driveList || (process.platform === 'win32' ? 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(c => c + ':\\') : ['/']);
    const quick = ['home', 'desktop', 'downloads', 'documents', 'pictures', 'videos', 'music'].map(id => ({ id, path: folder(id) })).filter(x => x.path);
    sweep();
    const s = await state();
    const [drives, quickOk, favorites, recents] = await Promise.all([
      Promise.all(roots.map(driveInfo)),
      Promise.all(quick.map(async q => ((await fsx.isDir(q.path)) ? q : null))),
      Promise.all(s.favorites.map(p => describe(p, path.basename(p) || p))),
      Promise.all(s.recents.map(p => describe(p, path.basename(p))))
    ]);
    return { ok: true, quick: quickOk.filter(Boolean), drives: drives.filter(Boolean), favorites: favorites.filter(Boolean), recents: recents.filter(Boolean) };
  }

  /** Miniatura feita pelo Windows (imagem, vídeo, PDF); '' quando não há. */
  async function thumb({ path: p, size }) {
    const abs = cleanPath(p);
    if (!makeThumb || !['image', 'video', 'doc'].includes(kindOf(abs, false))) return { ok: false, url: '' };
    const px = Math.max(96, Math.min(1024, Number(size) || 256));
    const url = await makeThumb(abs, px);
    return { ok: !!url, url };
  }

  let asked = ''; // o que a tela perguntou por último: só isso abre com "Abrir assim mesmo", e só se não mudou
  async function open({ path: p, confirmed }) {
    const abs = cleanPath(p);
    try {
      const real = await fsp.realpath(abs);
      const st = await fsp.stat(real);
      if (!st.isFile()) throw new Error(t('Escolha um arquivo.'));
      // vale o pior dos dois nomes: "foto.jpg" que aponta para um .exe pede confirmação
      const kinds = [kindOf(abs, false), kindOf(real, false)];
      if (kinds.some(k => !OPEN_KINDS.has(k))) {
        const key = `${real}|${st.size}|${st.mtimeMs}`, okd = confirmed === true && asked === key;
        asked = okd ? '' : key;
        if (!okd) return { ok: false, needsConfirm: true, program: kinds.includes('program') };
      }
      const err = await openPath(real);
      if (err) return { ok: false, error: t('O Windows não conseguiu abrir este arquivo.') };
      const s = await state();
      s.recents = [abs, ...s.recents.filter(x => x.toLowerCase() !== abs.toLowerCase())].slice(0, 12);
      save(s);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: human(e) };
    }
  }

  // ---- mudanças pequenas ----
  const taken = async p => { try { await fsp.lstat(p); return true; } catch (e) { if (e.code === 'ENOENT') return false; throw e; } };
  async function freeName(dir, name, isDirectory) {
    if (!(await taken(path.join(dir, name)))) return name;
    for (let n = 2; n < 10000; n++) { const x = numbered(name, n, isDirectory); if (!(await taken(path.join(dir, x)))) return x; }
    throw new Error(t('Não foi possível concluir.'));
  }
  const sameFile = async (a, b) => { const [x, y] = await Promise.all([fsp.lstat(a, { bigint: true }), fsp.lstat(b, { bigint: true })]); return x.ino === y.ino && x.dev === y.dev; };
  /** Dá o nome novo sem nunca tomar o de outro item. O rename do Windows sobrescreve arquivo calado; o link recusa. */
  async function renameNew(from, to, isDirectory) {
    if (await taken(to)) throw new Error(t('Já existe um item com esse nome aqui.'));
    if (!isDirectory) {
      try { await fsp.link(from, to); } catch (e) {
        if (e.code === 'EEXIST') throw new Error(t('Já existe um item com esse nome aqui.'));
        return fsp.rename(from, to); // disco sem esse recurso (exFAT)
      }
      try { await fsp.unlink(from); } catch (e) { await fsp.unlink(to).catch(x => log('[fork:files] nome duplo', x.message)); throw e; }
      return undefined;
    }
    return fsp.rename(from, to); // pasta: o Windows já recusa quando o nome existe
  }
  async function mkdir({ dir, name }) {
    try {
      const bad = badName(name);
      if (bad) throw new Error(bad);
      const target = path.join(await writableDir(dir), name);
      if (await taken(target)) throw new Error(t('Já existe um item com esse nome aqui.'));
      await fsp.mkdir(target);
      return { ok: true, path: path.join(cleanPath(dir), name) };
    } catch (e) { return { ok: false, error: human(e) }; }
  }
  async function rename({ path: p, name }) {
    try {
      const bad = badName(name);
      if (bad) throw new Error(bad);
      const { target, st } = await changeable(p);
      const to = path.join(path.dirname(target), name);
      if (to === target) return { ok: true, path: cleanPath(p) };
      if (to.toLowerCase() === target.toLowerCase() && await taken(to) && await sameFile(target, to)) await fsp.rename(target, to); // só a caixa das letras
      else await renameNew(target, to, !st.isFile());
      return { ok: true, path: path.join(path.dirname(cleanPath(p)), name) };
    } catch (e) { return { ok: false, error: human(e) }; }
  }
  const pathList = v => { const l = strList(v); if (!l.length || l.length > MAX_PATHS) throw new Error(t('Caminho inválido.')); return l; };
  async function toTrash(target) {
    await trashItem(target);
    if (await taken(target)) throw new Error(t('O item não foi para a Lixeira. Nada foi apagado.'));
  }
  async function trash({ paths }) {
    let done = 0;
    try {
      if (job) throw new Error(t('Espere a operação atual terminar.'));
      const items = [];
      for (const p of pathList(paths)) items.push(await changeable(p)); // confere todos antes de mexer no primeiro
      for (const it of items) { await toTrash(it.target); done++; }
      return { ok: true, done };
    } catch (e) {
      log('[fork:files] lixeira', e.message);
      return { ok: false, done, error: e && e.code ? human(e) : t('O item não foi para a Lixeira. Nada foi apagado.') + (e && e.message ? ' ' + e.message : '') };
    }
  }

  // ---- copiar, mover e extrair ----
  function start(op, run) {
    if (job) throw new Error(t('Espere a operação atual terminar.')); // dois pedidos juntos passaram pela primeira conferência
    const id = ++seq;
    const ctl = new AbortController();
    const me = { id, op, ctl, done: 0, total: 0, item: '', last: 0 };
    job = me;
    const emit = (st, extra) => onProgress({ id, op, state: st, done: me.done, total: me.total, item: me.item, ...extra });
    me.tick = (bytes, force) => { me.done += bytes; const now = Date.now(); if (force || now - me.last > 150) { me.last = now; emit('running'); } };
    me.promise = Promise.resolve().then(() => run(me)).then(
      r => { job = null; emit('done', r); },
      e => { job = null; if (!e || e.code !== 'CANCELED') log('[fork:files]', op, 'falhou:', e && e.message); emit(e && e.code === 'CANCELED' ? 'canceled' : 'error', { message: human(e) }); }
    );
    emit('running');
    return { ok: true, id };
  }
  const check = me => { if (me.ctl.signal.aborted) throw canceled(); };
  const cancel = ({ id } = {}) => { if (job && (!id || id === job.id)) { job.ctl.abort(); return { ok: true }; } return { ok: false }; };

  async function measure(root, me) {
    let bytes = 0;
    const st = await fsp.lstat(root);
    if (!st.isDirectory()) return st.isFile() ? st.size : 0;
    const stack = [root];
    while (stack.length) {
      check(me);
      const dir = stack.pop();
      for (const e of await fsp.readdir(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) stack.push(full);
        else if (e.isFile()) bytes += (await fsp.stat(full)).size;
      }
    }
    return bytes;
  }

  /** Copia arquivo ou árvore conferindo o tamanho. Atalho de pasta não é seguido: volta em `skipped`. */
  const zoneOf = async p => { if (process.platform !== 'win32') return null; try { return await fsp.readFile(p + ZONE); } catch { return null; } }; // sem a marca
  const setZone = (p, z) => fsp.writeFile(p + ZONE, z).catch(e => log('[fork:files] marca da internet', e.message));
  async function copyTree(src, dest, me) {
    const copied = [], dirs = [], skipped = [];
    async function one(from, to) {
      check(me);
      const st = await fsp.lstat(from);
      if (st.isDirectory()) {
        await fsp.mkdir(to);
        dirs.push(from);
        for (const n of await fsp.readdir(from)) await one(path.join(from, n), path.join(to, n));
        return;
      }
      if (!st.isFile()) { skipped.push(from); return; }
      me.item = path.basename(from);
      const meter = new Transform({ transform(chunk, _e, cb) { me.tick(chunk.length); cb(null, chunk); } });
      try {
        await pipeline(fs.createReadStream(from, { highWaterMark: 1 << 20 }), meter, fs.createWriteStream(to, { flags: 'wx', flush: true }), { signal: me.ctl.signal }); // flush: gravado de verdade antes de a origem sair
      } catch (e) { check(me); throw e; }
      const got = await fsp.stat(to), now = await fsp.lstat(from);
      if (got.size !== now.size || now.mtimeMs !== st.mtimeMs) throw new Error(t('O arquivo mudou durante a cópia: {nome}', { nome: path.basename(from) }));
      const zone = await zoneOf(from);
      if (zone) await setZone(to, zone);
      await fsp.utimes(to, st.atime, st.mtime).catch(e => log('[fork:files] data do arquivo', e.message));
      copied.push({ from, size: st.size, mtimeMs: st.mtimeMs });
    }
    await one(src, dest);
    return { copied, dirs, skipped };
  }
  /** Depois de mover entre discos: tira da origem só o que foi copiado e conferido. */
  async function removeMoved({ copied, dirs, skipped }) {
    let left = skipped.length;
    for (const f of copied) {
      try {
        const st = await fsp.lstat(f.from);
        if (st.size !== f.size || st.mtimeMs !== f.mtimeMs) { left++; continue; }
        await fsp.unlink(f.from);
      } catch (e) { left++; log('[fork:files] sobrou na origem', e.message); }
    }
    for (const d of dirs.reverse()) await fsp.rmdir(d).catch(e => { if (e.code !== 'ENOTEMPTY') log('[fork:files] pasta de origem', e.message); });
    return left;
  }

  const partName = me => `.${me.id}-${Date.now()}.fkpart`;
  /** Pasta provisória: anotada antes de existir e apagada no fim, dê certo ou não. */
  async function withStage(me, dir, fn) {
    await sweep();
    const s = await state(), stage = path.join(dir, partName(me));
    s.parts.push(stage);
    await save(s);
    try { return await fn(stage); } finally {
      const gone = await fsp.rm(stage, { recursive: true, force: true }).then(() => true, e => { log('[fork:files] limpeza', e.message); return false; }); // só a cópia
      if (gone) { s.parts = s.parts.filter(p => p !== stage); await save(s); }
    }
  }
  /** O item pronto toma o lugar final. Substituir: o antigo vai antes para a Lixeira. */
  async function place(stage, dir, name, isDirectory, conflict) {
    let final = name;
    if (await taken(path.join(dir, name))) {
      if (conflict === 'replace') { await changeable(path.join(dir, name)); await toTrash(path.join(dir, name)); }
      else if (conflict === 'both') final = await freeName(dir, name, isDirectory);
      else throw new Error(t('Já existe um item com esse nome aqui.'));
    }
    await renameNew(stage, path.join(dir, final), isDirectory);
    return final;
  }

  async function transfer({ op, paths, dir, conflict }) {
    try {
      if (job) throw new Error(t('Espere a operação atual terminar.'));
      if (op !== 'copy' && op !== 'move') throw new Error(t('Não foi possível concluir.'));
      if (conflict && !['replace', 'both', 'skip'].includes(conflict)) throw new Error(t('Não foi possível concluir.'));
      const dest = await writableDir(dir);
      const items = [], names = new Set(), conflicts = [];
      for (const p of pathList(paths)) {
        let target = op === 'move' ? (await changeable(p)).target : await entryOf(p);
        const st = await fsp.lstat(target);
        if (st.isSymbolicLink()) throw new Error(t('Atalhos de pasta não podem ser copiados nem movidos por aqui.'));
        if (op === 'copy') target = await realLocal(target); // nome curto 8.3
        if (st.isDirectory() && isSameOrInside(dest, target)) {
          if (op === 'move' || path.dirname(target).toLowerCase() !== dest.toLowerCase()) throw new Error(t('Uma pasta não pode ir para dentro dela mesma.'));
        }
        const name = path.basename(target), same = path.dirname(target).toLowerCase() === dest.toLowerCase();
        if (same && op === 'move') continue; // já está aqui
        if (names.has(name.toLowerCase())) throw new Error(t('Há dois itens com o mesmo nome na seleção.'));
        names.add(name.toLowerCase());
        const clash = !same && await taken(path.join(dest, name));
        if (clash) conflicts.push(name);
        items.push({ target, name, st, same, clash });
      }
      if (!items.length) return { ok: true, nothing: true };
      if (conflicts.length && !conflict) return { ok: false, conflicts };
      return start(op, me => runTransfer(me, op, items.filter(i => !(i.clash && conflict === 'skip')), dest, conflict));
    } catch (e) { return { ok: false, error: human(e) }; }
  }

  async function runTransfer(me, op, items, dest, conflict) {
    const destDev = (await fsp.stat(dest)).dev;
    for (const it of items) { it.byCopy = op === 'copy' || it.st.dev !== destDev; if (it.byCopy) me.total += await measure(it.target, me); }
    const fsInfo = await fsp.statfs(dest).catch(() => null);
    if (fsInfo && me.total > fsInfo.bavail * fsInfo.bsize) throw Object.assign(new Error(), { code: 'ENOSPC' });
    let left = 0;
    const done = [];
    for (const it of items) {
      check(me);
      me.item = it.name;
      const isDirectory = it.st.isDirectory();
      const policy = it.same ? 'both' : conflict;
      if (it.byCopy) {
        const res = await withStage(me, dest, async stage => {
          const r = await copyTree(it.target, stage, me);
          check(me);
          done.push(await place(stage, dest, it.name, isDirectory, policy));
          return r;
        });
        if (op === 'move') left += await removeMoved(res); else left += res.skipped.length;
      } else {
        done.push(await place(it.target, dest, it.name, isDirectory, policy)); // mesmo disco: vai direto da origem para o lugar
      }
    }
    return { dir: dest, names: done, left };
  }

  async function extract({ path: p }) {
    try {
      if (job) throw new Error(t('Espere a operação atual terminar.'));
      const abs = cleanPath(p);
      const zip = await fsp.realpath(abs);
      if (extOf(zip) !== 'zip' || !(await fsp.stat(zip)).isFile()) throw new Error(t('Só arquivos .zip podem ser extraídos por aqui.'));
      const dest = await writableDir(path.dirname(abs));
      return start('extract', me => runExtract(me, zip, dest, path.basename(abs)));
    } catch (e) { return { ok: false, error: human(e) }; }
  }
  async function runExtract(me, zip, dest, fileName) {
    me.item = fileName;
    const info = await fsp.statfs(dest);
    const room = info.bavail * info.bsize - Math.min(2 * 1024 ** 3, info.blocks * info.bsize * 0.05); // o disco nunca fica cheio por causa de um zip
    if (room <= 0) throw Object.assign(new Error(), { code: 'ENOSPC' });
    return withStage(me, dest, async stage => {
      let res;
      try {
        res = await (extractZip || require('./auto-updater').extractZipSafe)(zip, stage, me.ctl.signal, { maxBytes: room, maxEntries: 200000 });
      } catch (e) { check(me); throw e; }
      check(me);
      if (!res.files.length) throw new Error(t('O arquivo zip está vazio.'));
      const zone = await zoneOf(zip); // o que saiu do zip veio de onde o zip veio
      if (zone) await fsx.mapLimit(res.files, 8, f => { check(me); return setZone(path.join(stage, ...f.split('/')), zone); });
      check(me);
      const base = path.basename(fileName, path.extname(fileName)).replace(/[. ]+$/, '') || 'zip';
      const name = await place(res.root, dest, badName(base) ? 'zip' : base, true, 'both');
      return { dir: dest, names: [name], left: 0, files: res.files.length };
    });
  }

  const status = () => (job ? { ok: true, id: job.id, op: job.op, state: 'running', done: job.done, total: job.total, item: job.item } : { ok: true, state: 'idle' });
  async function dispose() { if (job) { job.ctl.abort(); await job.promise; } await saving; }

  return { places, list, thumb, open, favorite, mkdir, rename, trash, transfer, extract, cancel, status, dispose };
}

module.exports = { createFileManager, cleanPath, badName, numbered, kindOf, extOf, KINDS };
