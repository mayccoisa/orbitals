'use strict';
// [FORK] Mods na nuvem (docs/MODS-NUVEM-PLAN.md, fatia 2): leva os mods de um jogo de um aparelho para outro da mesma conta.
// Nada roda sozinho: tudo parte de um botão. O jogo é reconhecido pelo nome (titleKey), porque o id muda entre lojas.
// O motor que mexe na pasta do jogo é o de mods.js (internals.applyModSet); aqui só entram conteúdo já conferido.
const fsp = require('fs/promises');
const path = require('path');
const { t } = require('./i18n');
const fsx = require('./util/fsx');
const { titleKey } = require('./util/game-identity');
const { MAX_MOD_FILES, MAX_MOD_BYTES } = require('./mods');
const {
  MAX_PIECE_BYTES, SHA_RE, sha256, isSafePathSet, contentId, describeMod, packMod, unpackMod
} = require('./util/mod-package');

const API = '/api/device/mods';
const MAX_MANIFEST_BYTES = 8 * 1024 * 1024;
const MAX_MODS = 200;
const MAX_GAME_BYTES = 4 * MAX_MOD_BYTES;
const DISK_MARGIN = 256 * 1024 * 1024;
const PROGRESS_MS = 200;

const errorWith = (code, message) => Object.assign(new Error(message), { code });
const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
const isSize = v => Number.isSafeInteger(v) && v >= 0;
const byOrder = (a, b) => (Number(a.order) || 0) - (Number(b.order) || 0);

function cloudKey(title) {
  return titleKey(title).slice(0, 96);
}

/** Manifesto da nuvem é entrada hostil: devolve a versão limpa, na ordem, ou lança. */
function parseManifest(raw) {
  const bad = () => errorWith('MANIFESTO', t('A lista de mods da nuvem está inválida, e nada foi alterado. Envie os mods de novo pelo outro aparelho.'));
  if (isObject(raw) && Number(raw.versao) > 1) throw errorWith('MANIFESTO', t('Os mods foram enviados por uma versão mais nova do Orbitals. Atualize este aparelho.'));
  if (!isObject(raw) || raw.versao !== 1 || typeof raw.revisao !== 'string' || !raw.revisao || raw.revisao.length > 100) throw bad();
  if (!Array.isArray(raw.mods) || raw.mods.length > MAX_MODS) throw bad();
  const ids = new Set();
  let total = 0;
  const mods = raw.mods.map(m => {
    if (!isObject(m) || !SHA_RE.test(m.id) || ids.has(m.id) || typeof m.nome !== 'string' || !Number.isFinite(m.ordem)) throw bad();
    ids.add(m.id);
    if (!Array.isArray(m.arquivos) || !m.arquivos.length || m.arquivos.length > MAX_MOD_FILES) throw bad();
    if (!Array.isArray(m.pecas) || !m.pecas.length) throw bad();
    if (!m.arquivos.every(a => isObject(a) && isSize(a.tamanho) && SHA_RE.test(a.sha256))) throw bad();
    if (!m.pecas.every(p => isObject(p) && SHA_RE.test(p.sha256) && isSize(p.tamanho) && p.tamanho <= MAX_PIECE_BYTES)) throw bad();
    if (!isSafePathSet(m.arquivos.map(a => a.caminho))) throw bad();
    const arquivos = m.arquivos.map(a => ({ caminho: a.caminho, tamanho: a.tamanho, sha256: a.sha256 }));
    const bytes = arquivos.reduce((n, a) => n + a.tamanho, 0);
    total += bytes;
    if (bytes > MAX_MOD_BYTES || total > MAX_GAME_BYTES || contentId(arquivos) !== m.id) throw bad();
    return {
      id: m.id,
      nome: m.nome.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 80) || 'Mod',
      ativo: m.ativo === true,
      ordem: m.ordem,
      bytes,
      arquivos,
      pecas: m.pecas.map(p => ({ sha256: p.sha256, tamanho: p.tamanho }))
    };
  }).sort((a, b) => a.ordem - b.ordem);
  return {
    revisao: raw.revisao,
    enviadoEm: String(raw.enviadoEm || '').slice(0, 40),
    aparelhoNome: String(raw.aparelhoNome || '').slice(0, 120),
    mods
  };
}

/** Dois mods com o mesmo conteúdo são um só na nuvem: fica o que manda na pasta do jogo (o último ligado). */
function dedupeById(list) {
  const best = new Map();
  for (const m of list) {
    const cur = best.get(m.id);
    if (!cur || m.ativo || !cur.ativo) best.set(m.id, m);
  }
  return list.filter(m => best.get(m.id) === m);
}

async function defaultFreeSpace(dir) {
  let cur = path.resolve(dir);
  while (!(await fsx.isDir(cur))) {
    const up = path.dirname(cur);
    if (up === cur) return Infinity;
    cur = up;
  }
  const st = await fsp.statfs(cur);
  return st.bavail * st.bsize;
}

/** Progresso com vazão limitada: troca de fase e fim sempre saem; o resto, no máximo um a cada PROGRESS_MS. */
function createProgress(emit, gameId, now = Date.now) {
  let last = 0;
  let phase = '';
  let done = 0;
  let total = 0;
  const send = force => {
    const ts = now();
    if (!force && ts - last < PROGRESS_MS) return;
    last = ts;
    emit({ gameId, fase: phase, feito: Math.min(done, total), total });
  };
  return {
    start(fase, tot = 0) { phase = fase; done = 0; total = tot; send(true); },
    add(n) { done += n; send(done >= total); }
  };
}

function createModsCloud({
  mods,
  request,
  hasAccount = () => true,
  getTitle,
  emit = () => {},
  freeSpace = defaultFreeSpace,
  retryDelays = [600, 2500],
  pieceBytes,
  log = () => {},
  now = Date.now
}) {
  const core = mods.internals;
  const aborts = new Map(); // gameId -> AbortController, enquanto ainda dá para cancelar
  const logf = (...a) => { try { log('[fork:mods-cloud]', ...a); } catch (e) { void e; } };

  // --- Nuvem ---

  function httpError(status, body) {
    let erro = '';
    try { erro = String(JSON.parse(body.toString('utf8')).erro || '').slice(0, 400); } catch { erro = ''; }
    const byStatus = {
      401: ['SEM_CONTA', t('Este aparelho não está mais ligado à sua conta. Entre de novo no Orbitals Cloud, em Configurações, e tente outra vez.')],
      402: ['PLANO', t('Os mods na nuvem não estão incluídos no plano desta conta. Confira o plano no site do Orbitals.')],
      403: ['CONTA', t('Os mods na nuvem ainda não estão liberados para esta conta. Entre com a conta liberada para usar.')],
      413: ['COTA', erro || t('Os mods não cabem no espaço da nuvem. Tire da nuvem os mods de outro jogo ou envie menos mods.')]
    }[status];
    const e = byStatus ? errorWith(...byStatus) : errorWith('SERVIDOR', status >= 500
      ? t('A nuvem está com problema agora. Tente de novo em alguns minutos.')
      : erro || t('O servidor respondeu HTTP {status}.', { status }));
    e.status = status;
    return e;
  }

  const wait = (ms, signal) => new Promise((resolve, reject) => {
    if (signal && signal.aborted) { reject(signal.reason); return; }
    const onAbort = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { if (signal) signal.removeEventListener('abort', onAbort); resolve(); }, ms);
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
  });

  // Repete em queda de rede e 5xx. Devolve { status, body, tries } dos status em `accept`; o resto vira erro com instrução.
  async function http(apiPath, opts = {}, accept = [200]) {
    for (let i = 0; ; i++) {
      if (opts.signal) opts.signal.throwIfAborted();
      let res = null;
      try {
        res = await request(apiPath, opts);
      } catch (e) {
        if (opts.signal && opts.signal.aborted) throw e;
        if (e.statusCode === 401) throw errorWith('SEM_CONTA', e.message);
        const network = typeof e.code === 'string' && e.code !== 'RESPONSE_TOO_LARGE';
        if (!network) throw e;
        if (i >= retryDelays.length) {
          logf('rede:', opts.method || 'GET', e.code);
          throw errorWith('REDE', t('Sem conexão com a nuvem. Confira a internet e tente de novo.'));
        }
      }
      if (res) {
        if (accept.includes(res.status)) return { status: res.status, body: res.body || Buffer.alloc(0), tries: i + 1 };
        if (res.status < 500 || i >= retryDelays.length) throw httpError(res.status, res.body || Buffer.alloc(0));
      }
      await wait(retryDelays[i], opts.signal);
    }
  }

  async function fetchManifest(key, signal) {
    const res = await http(`${API}/${key}`, { signal, maxBytes: MAX_MANIFEST_BYTES + 65536 }, [200, 404]);
    if (res.status === 404) return null;
    let raw;
    try { raw = JSON.parse(res.body.toString('utf8')); } catch { raw = null; }
    return parseManifest(raw);
  }

  // --- Este aparelho ---

  async function gameKey(gameId) {
    const title = String((await getTitle(gameId)) || '').trim();
    if (!title) throw errorWith('JOGO', t('Jogo não encontrado na biblioteca.'));
    const key = cloudKey(title);
    if (!key) throw errorWith('JOGO', t('O nome deste jogo não tem letras nem números que a nuvem reconheça.'));
    return { title: title.slice(0, 300), key };
  }

  const linkFile = p => path.join(p.gameRoot, 'mods-nuvem.json');

  // revisao: a última que este aparelho enviou ou baixou. vinculos: modId -> id do conteúdo que estava na nuvem.
  async function readLink(p) {
    const raw = await fsx.readJson(linkFile(p), null);
    const o = isObject(raw) ? raw : {};
    return {
      revisao: typeof o.revisao === 'string' ? o.revisao : '',
      enviadoAqui: o.enviadoAqui === true,
      sincronizadoEm: Number(o.sincronizadoEm) || 0,
      vinculos: isObject(o.vinculos) ? o.vinculos : {},
      hashes: isObject(o.hashes) ? o.hashes : {}
    };
  }
  const writeLink = (p, link) => fsx.writeJsonAtomic(linkFile(p), link);

  async function describeLocal(p, state, link, { signal, progress, onlyKnown = false } = {}) {
    const list = state.mods.filter(m => Array.isArray(m.files) && m.files.length).sort(byOrder);
    const out = [];
    const hashes = {};
    if (progress) progress.start('conferindo', list.reduce((n, m) => n + m.files.length, 0));
    for (const m of list) {
      const dir = path.resolve(p.modsDir, String(m.id));
      const info = await describeMod(dir, m.files, {
        known: link.hashes[m.id] || {}, signal, onlyKnown, onBytes: progress ? () => progress.add(1) : undefined
      });
      if (!info) return null;
      hashes[m.id] = info.known;
      out.push({ modId: m.id, dir, nome: String(m.name || 'Mod'), ativo: !!m.enabled, id: info.id, arquivos: info.arquivos, bytes: info.bytes });
    }
    if (!onlyKnown) link.hashes = hashes;
    return out;
  }

  const sameSet = (local, cloud) => local.length === cloud.length
    && local.every((m, i) => m.id === cloud[i].id && m.ativo === cloud[i].ativo);

  function startOperation(gameId, kind, fn) {
    const id = String(gameId || '').trim();
    return core.runOperation(id, kind, async p => {
      const ac = new AbortController();
      aborts.set(id, ac);
      try {
        return await fn({ id, p, signal: ac.signal, progress: createProgress(emit, id, now), lock: () => aborts.delete(id) });
      } catch (e) {
        if (ac.signal.aborted) return { ok: false, canceled: true };
        throw e;
      } finally {
        aborts.delete(id);
        emit({ gameId: id, fase: 'fim', feito: 0, total: 0 });
      }
    });
  }

  // --- Ações ---

  async function getState({ gameId } = {}) {
    const id = String(gameId || '').trim();
    const { title, key } = await gameKey(id);
    const p = await core.paths(id);
    const [link, state] = await Promise.all([readLink(p), core.readState(id)]);
    const base = {
      ok: true, gameId: id, chave: key, titulo: title, operacao: core.currentOperation(id), jogando: core.isGameRunning(),
      modsLocais: state.mods.length, sincronizadoEm: link.sincronizadoEm,
      nuvem: null, igual: null, mudouNaNuvem: false, espaco: null, erro: null
    };
    if (!hasAccount()) {
      return { ...base, erro: { codigo: 'SEM_CONTA', mensagem: t('Entre na sua conta do Orbitals Cloud neste aparelho para usar os mods na nuvem.') } };
    }
    try {
      const [cloud, list] = await Promise.all([
        fetchManifest(key),
        http(API, { maxBytes: MAX_MANIFEST_BYTES }).then(r => JSON.parse(r.body.toString('utf8'))).catch(e => { logf('espaço da nuvem:', e.message); return null; })
      ]);
      if (isObject(list)) base.espaco = { usados: Number(list.usados) || 0, limiteTotal: Number(list.limiteTotal) || 0, limiteJogo: Number(list.limiteJogo) || 0 };
      base.mudouNaNuvem = (cloud ? cloud.revisao : '') !== link.revisao;
      if (!cloud) return base;
      // sem ler arquivo nenhum: só o que já tem hash conferido. Quando falta algum, `igual` fica null (não sei)
      const local = await describeLocal(p, state, link, { onlyKnown: true });
      const here = new Set((local || []).map(m => m.id));
      base.igual = local ? sameSet(dedupeById(local), cloud.mods) : null;
      base.nuvem = {
        revisao: cloud.revisao, enviadoEm: cloud.enviadoEm, aparelhoNome: cloud.aparelhoNome,
        desteAparelho: link.enviadoAqui && cloud.revisao === link.revisao,
        bytes: cloud.mods.reduce((n, m) => n + m.bytes, 0),
        bytesDownload: cloud.mods.reduce((n, m) => n + m.pecas.reduce((a, x) => a + x.tamanho, 0), 0),
        mods: cloud.mods.map(m => ({ nome: m.nome, ativo: m.ativo, bytes: m.bytes, arquivos: m.arquivos.length, noAparelho: local ? here.has(m.id) : null }))
      };
      return base;
    } catch (e) {
      logf('estado:', e.message);
      return { ...base, erro: { codigo: String(e.code || 'ERRO'), mensagem: e.message } };
    }
  }

  function checkUploadable(list) {
    if (!list.length) throw errorWith('VAZIO', t('Este jogo não tem mods para enviar.'));
    if (list.length > MAX_MODS) throw errorWith('LIMITE', t('São no máximo {n} mods por jogo na nuvem.', { n: MAX_MODS }));
    for (const m of list) {
      if (m.arquivos.length > MAX_MOD_FILES) throw errorWith('LIMITE', t('O mod {mod} tem arquivos demais para a nuvem.', { mod: m.nome }));
      if (!isSafePathSet(m.arquivos.map(a => a.caminho))) {
        throw errorWith('CAMINHO', t('O mod {mod} tem um arquivo com nome que o Windows não aceita. Remova esse mod e tente de novo.', { mod: m.nome }));
      }
    }
  }

  // Só sobe o pedaço que a nuvem não tem; um pedaço por vez na memória.
  async function uploadMod(key, m, { signal, progress }) {
    const pecas = [];
    for await (const piece of packMod(m.dir, m.arquivos, { signal, pieceBytes, onBytes: n => progress.add(n) })) {
      const url = `${API}/${key}/pecas/${piece.sha256}`;
      const head = await http(url, { method: 'HEAD', signal }, [200, 404]);
      if (head.status === 404) {
        await http(url, { method: 'PUT', body: piece.data, contentType: 'application/octet-stream', timeoutMs: 300000, signal }, [200, 201]);
      }
      pecas.push({ sha256: piece.sha256, tamanho: piece.tamanho });
    }
    return pecas;
  }

  const conflictOf = info => ({
    ok: false,
    conflict: {
      aparelhoNome: String(info.aparelhoNome || ''), enviadoEm: String(info.enviadoEm || ''),
      revisao: String(info.revisao || ''), removidoDaNuvem: !info.revisao
    }
  });

  async function upload({ gameId, force = false, revisao = '' } = {}) {
    const { title, key } = await gameKey(gameId);
    return startOperation(gameId, 'enviar', async ({ id, p, signal, progress }) => {
      await core.absorbEditedConfigs(id);
      const link = await readLink(p);
      const local = await describeLocal(p, await core.readState(id), link, { signal, progress });
      const list = dedupeById(local);
      checkUploadable(list);
      await writeLink(p, link); // os hashes já valem, mesmo que o envio pare no meio

      const cloud = await fetchManifest(key, signal);
      const finish = async (rev, enviados) => {
        link.revisao = rev;
        link.enviadoAqui = true;
        link.sincronizadoEm = now();
        link.vinculos = Object.fromEntries(local.map(m => [m.modId, m.id]));
        await writeLink(p, link);
        logf('enviado:', id, `${list.length} mods, ${enviados} reempacotados`);
        return { ok: true, revisao: rev, mods: list.length, enviados, semMudanca: false };
      };
      if (cloud && sameSet(list, cloud.mods) && list.every((m, i) => m.nome.slice(0, 80) === cloud.mods[i].nome)) {
        return { ...(await finish(cloud.revisao, 0)), semMudanca: true };
      }
      // antes de subir gigabytes: outro aparelho mexeu na nuvem depois da última sincronização deste?
      const base = force ? String(revisao || '') : link.revisao;
      if ((cloud ? cloud.revisao : '') !== base) return conflictOf(cloud || {});

      let reuse = new Map((cloud ? cloud.mods : []).map(m => [m.id, m.pecas]));
      for (;;) {
        const pending = list.filter(m => !reuse.has(m.id));
        progress.start('enviando', pending.reduce((n, m) => n + m.bytes, 0));
        const pieces = new Map(reuse);
        for (const m of pending) pieces.set(m.id, await uploadMod(key, m, { signal, progress }));
        const mods = list.map((m, i) => ({
          id: m.id, nome: m.nome.slice(0, 300).trim() || 'Mod', ativo: m.ativo, ordem: i + 1, bytes: m.bytes, arquivos: m.arquivos, pecas: pieces.get(m.id)
        }));
        const body = Buffer.from(JSON.stringify({ versao: 1, titulo: title, revisaoBase: base, mods }), 'utf8');
        if (body.length > MAX_MANIFEST_BYTES) throw errorWith('LIMITE', t('Os mods deste jogo têm arquivos demais para a nuvem. Envie menos mods.'));
        const res = await http(`${API}/${key}`, { method: 'PUT', body, contentType: 'application/json; charset=utf-8', signal }, [200, 201, 409, 422]);
        if (res.status === 422) {
          // uma peça reaproveitada sumiu da nuvem no intervalo: refaz tudo uma vez, sem confiar no manifesto antigo
          if (!reuse.size) throw httpError(422, res.body);
          reuse = new Map();
          continue;
        }
        const info = JSON.parse(res.body.toString('utf8') || '{}');
        if (res.status === 409) {
          // a resposta do 1º envio pode ter se perdido no caminho: se o que está lá é o nosso, deu certo
          const mine = res.tries > 1 ? await fetchManifest(key, signal) : null;
          if (mine && sameSet(list, mine.mods)) return finish(mine.revisao, pending.length);
          return conflictOf(info);
        }
        return finish(String(info.revisao || ''), pending.length);
      }
    });
  }

  async function* downloadPieces(key, mod, { signal, progress }) {
    for (const piece of mod.pecas) {
      const res = await http(`${API}/${key}/pecas/${piece.sha256}`, { signal, timeoutMs: 300000, maxBytes: piece.tamanho }, [200, 404]);
      if (res.status === 404) throw errorWith('PECA', t('Falta uma parte dos mods na nuvem. Envie de novo pelo outro aparelho.'));
      if (res.body.length !== piece.tamanho || sha256(res.body) !== piece.sha256) {
        throw errorWith('PECA', t('Uma parte dos mods chegou corrompida, e nada foi alterado. Tente baixar de novo.'));
      }
      progress.add(piece.tamanho);
      yield res.body;
    }
  }

  async function checkSpace(p, gameDir, bytes) {
    const need = bytes + DISK_MARGIN;
    const other = path.parse(p.root).root.toLowerCase() !== path.parse(gameDir).root.toLowerCase();
    for (const dir of other ? [p.gameRoot, gameDir] : [p.gameRoot]) {
      if ((await freeSpace(dir)) < need) {
        throw errorWith('DISCO', t('Falta espaço no disco {disco} para baixar os mods: são necessários {gb} GB livres.', {
          disco: path.parse(dir).root, gb: (need / 1024 ** 3).toFixed(1).replace('.', ',')
        }));
      }
    }
  }

  async function download({ gameId } = {}) {
    const { key } = await gameKey(gameId);
    return startOperation(gameId, 'baixar', async ({ id, p, signal, progress, lock }) => {
      const gameDir = await core.gameDir(id);
      if (!gameDir) return { ok: false, needsGameDir: true };
      const cloud = await fetchManifest(key, signal);
      if (!cloud || !cloud.mods.length) throw errorWith('VAZIO', t('Não há mods deste jogo na nuvem.'));

      await core.absorbEditedConfigs(id);
      const link = await readLink(p);
      const local = await describeLocal(p, await core.readState(id), link, { signal, progress });
      const localById = new Map(dedupeById(local).map(m => [m.id, m.modId]));
      const missing = cloud.mods.filter(m => !localById.has(m.id));
      await checkSpace(p, gameDir, missing.reduce((n, m) => n + m.bytes, 0));

      const tmp = path.join(p.modsDir, `.tmp-op-${core.newModId()}`);
      try {
        progress.start('baixando', missing.reduce((n, m) => n + m.pecas.reduce((a, x) => a + x.tamanho, 0), 0));
        const fresh = new Map(); // id do conteúdo -> { modId, dir }
        for (const m of missing) {
          const modId = core.newModId();
          const dir = path.join(tmp, modId);
          await fsp.mkdir(dir, { recursive: true });
          await unpackMod(downloadPieces(key, m, { signal, progress }), m.arquivos, dir, { signal });
          fresh.set(m.id, { modId, dir });
        }
        signal.throwIfAborted();
        lock(); // daqui em diante não cancela: ou aplica tudo, ou volta tudo

        progress.start('aplicando', 1);
        let replaced = 0;
        const state = await core.applyModSet(id, current => {
          const byId = new Map(current.map(m => [m.id, m]));
          const used = new Set();
          const next = cloud.mods.map(m => {
            const got = fresh.get(m.id);
            if (got) {
              return { id: got.modId, name: m.nome, enabled: m.ativo, order: 0, addedAt: now(), files: m.arquivos.map(a => a.caminho) };
            }
            const mine = byId.get(localById.get(m.id));
            if (!mine) throw new Error(t('Os mods deste jogo mudaram durante o download. Tente de novo.'));
            used.add(mine.id);
            return { ...mine, enabled: m.ativo };
          });
          // sai só o que já esteve na nuvem e agora tem outra versão com o mesmo nome; mod só deste aparelho fica, no fim
          const cloudNames = new Set(cloud.mods.map(m => titleKey(m.nome) || m.nome));
          const saem = [];
          for (const m of current.slice().sort(byOrder)) {
            if (used.has(m.id)) continue;
            if (link.vinculos[m.id] && cloudNames.has(titleKey(m.name) || m.name)) saem.push(m.id);
            else next.push(m);
          }
          next.forEach((m, i) => { m.order = i + 1; });
          replaced = saem.length;
          return { mods: next, novas: [...fresh.values()], saem };
        });
        progress.add(1);

        link.revisao = cloud.revisao;
        link.enviadoAqui = false;
        link.sincronizadoEm = now();
        link.vinculos = Object.fromEntries(cloud.mods.map(m => [fresh.has(m.id) ? fresh.get(m.id).modId : localById.get(m.id), m.id]));
        for (const m of missing) {
          const { modId } = fresh.get(m.id);
          const known = {};
          await fsx.mapLimit(m.arquivos, 6, async a => {
            const st = await fsx.statOrNull(path.resolve(p.modsDir, modId, a.caminho));
            if (st) known[a.caminho] = { size: st.size, mtimeMs: st.mtimeMs, sha256: a.sha256 };
          });
          link.hashes[modId] = known;
        }
        // os mods já estão ativos: não gravar o vínculo só faz a próxima comparação reler os arquivos
        await writeLink(p, link).catch(e => logf('vínculo não gravado:', e.message));
        logf('baixado:', id, `${missing.length} novos, ${cloud.mods.length - missing.length} já no aparelho, ${replaced} substituídos`);
        return { ok: true, revisao: cloud.revisao, baixados: missing.length, jaNoAparelho: cloud.mods.length - missing.length, substituidos: replaced, state };
      } finally {
        await fsp.rm(tmp, { recursive: true, force: true }).catch(e => logf('limpeza temporária:', e.message));
      }
    });
  }

  async function remove({ gameId } = {}) {
    const { key } = await gameKey(gameId);
    return startOperation(gameId, 'remover', async ({ p, signal }) => {
      await http(`${API}/${key}`, { method: 'DELETE', signal }, [200, 204, 404]);
      const link = await readLink(p);
      await writeLink(p, { ...link, revisao: '', enviadoAqui: false, vinculos: {} });
      return { ok: true };
    });
  }

  function cancel({ gameId } = {}) {
    const ac = aborts.get(String(gameId || '').trim());
    if (ac) ac.abort();
    return { ok: !!ac };
  }

  return { getState, upload, download, remove, cancel };
}

module.exports = { createModsCloud, cloudKey, parseManifest, createProgress, defaultFreeSpace };
