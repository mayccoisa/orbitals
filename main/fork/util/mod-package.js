'use strict';
// [FORK] Conteúdo de um mod: hash dos arquivos, identidade, pacote (gzip em pedaços) e a conferência de tudo que chega de
// fora. Usado por mods-cloud.js e mods-import.js (docs/MODS-NUVEM-PLAN.md). Nada aqui conhece a nuvem nem o jogo.
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const { t } = require('../i18n');
const fsx = require('./fsx');
const { isInside } = require('./safe-path');

const PIECE_BYTES = 32 * 1024 * 1024;
const MAX_PIECE_BYTES = 100 * 1024 * 1024;
const SHA_RE = /^[a-f0-9]{64}$/;
// COM¹, COM² e COM³ também são dispositivos para o Windows
const RESERVED_RE = /^(con|prn|aux|nul|conin\$|conout\$|com[\d¹²³]|lpt[\d¹²³])(\.|$)/i;

const sha256 = data => crypto.createHash('sha256').update(data).digest('hex');
const byCodePoint = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Caminho relativo que pode ser gravado no Windows sem sair da pasta nem virar outra coisa. */
function isSafeRelPath(rel) {
  if (typeof rel !== 'string' || !rel || rel.length > 1024) return false;
  if (/[\\:<>"|?*\u0000-\u001f]/.test(rel)) return false;
  return rel.split('/').every(s => s !== '' && !/[. ]$/.test(s) && !RESERVED_RE.test(s));
}

/** Lista de caminhos segura em conjunto: sem repetido que só muda a caixa e sem arquivo com nome de pasta de outro. */
function isSafePathSet(rels) {
  const files = new Set();
  for (const rel of rels) {
    if (!isSafeRelPath(rel)) return false;
    const key = rel.normalize('NFC').toLowerCase();
    if (files.has(key)) return false;
    files.add(key);
  }
  for (const key of files) {
    for (let i = key.indexOf('/'); i > 0; i = key.indexOf('/', i + 1)) if (files.has(key.slice(0, i))) return false;
  }
  return true;
}

async function hashFile(file, { signal } = {}) {
  const hash = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(file, { signal })) hash.update(chunk);
  return hash.digest('hex');
}

/** O mesmo conteúdo tem o mesmo id em qualquer aparelho. */
function contentId(files) {
  return sha256(files.map(f => `${f.caminho}:${f.sha256}`).sort(byCodePoint).join('\n'));
}

/**
 * Retrato do mod a partir do disco. `known` (rel -> { size, mtimeMs, sha256 }) só poupa a leitura do arquivo cujo tamanho
 * e data não mudaram: o deploy é por hardlink, então o jogo pode ter editado a config direto no staging.
 */
async function describeMod(dir, rels, { known = {}, signal, onBytes = () => {}, onlyKnown = false } = {}) {
  const sorted = rels.slice().sort(byCodePoint);
  const next = {};
  let missing = false;
  const files = await fsx.mapLimit(sorted, 4, async rel => {
    if (signal) signal.throwIfAborted();
    if (missing) return null;
    const full = path.resolve(dir, rel);
    if (!isInside(full, dir)) throw new Error(t('Caminho inválido no mod: {arquivo}', { arquivo: rel }));
    const st = await fsx.statOrNull(full);
    if (!st || !st.isFile()) {
      if (onlyKnown) { missing = true; return null; }
      throw new Error(t('Arquivo do mod não encontrado: {arquivo}. Remova o mod e adicione de novo.', { arquivo: rel }));
    }
    const old = known[rel];
    let sha = old && old.size === st.size && old.mtimeMs === st.mtimeMs ? old.sha256 : '';
    if (!sha) {
      if (onlyKnown) { missing = true; return null; }
      sha = await hashFile(full, { signal });
    }
    onBytes(st.size);
    next[rel] = { size: st.size, mtimeMs: st.mtimeMs, sha256: sha };
    return { caminho: rel, tamanho: st.size, sha256: sha };
  });
  if (missing) return null;
  return { id: contentId(files), arquivos: files, bytes: files.reduce((n, f) => n + f.tamanho, 0), known: next };
}

/** Pedaços do pacote, um por vez na memória. Confere se cada arquivo ainda é o que foi descrito. */
async function* packMod(dir, files, { signal, pieceBytes = PIECE_BYTES, onBytes = () => {} } = {}) {
  async function* contents() {
    for (const f of files) {
      const hash = crypto.createHash('sha256');
      for await (const chunk of fs.createReadStream(path.resolve(dir, f.caminho), { signal })) {
        hash.update(chunk);
        onBytes(chunk.length);
        yield chunk;
      }
      if (hash.digest('hex') !== f.sha256) throw new Error(t('Um arquivo do mod mudou durante o envio ({arquivo}). Envie de novo.', { arquivo: f.caminho }));
    }
  }
  const gzip = zlib.createGzip();
  const done = pipeline(Readable.from(contents(), { objectMode: false }), gzip, { signal });
  done.catch(() => gzip.destroy()); // o erro sai no await abaixo; aqui só não deixa a rejeição solta
  let held = [];
  let size = 0;
  try {
    for await (let chunk of gzip) {
      while (size + chunk.length >= pieceBytes) {
        const cut = pieceBytes - size;
        held.push(chunk.subarray(0, cut));
        const data = Buffer.concat(held);
        chunk = chunk.subarray(cut);
        held = [];
        size = 0;
        yield { sha256: sha256(data), tamanho: data.length, data };
      }
      if (chunk.length) { held.push(chunk); size += chunk.length; }
    }
  } catch (e) {
    await done; // o motivo real (arquivo que mudou, cancelamento) vem do pipeline
    throw e;
  }
  await done;
  if (size) { const data = Buffer.concat(held); yield { sha256: sha256(data), tamanho: data.length, data }; }
}

/** Desfaz o pacote em `destDir`. `pieces` entrega Buffers já conferidos. Grava só o que a lista declara, nem um byte a mais. */
async function unpackMod(pieces, files, destDir, { signal, onBytes = () => {} } = {}) {
  await pipeline(pieces, zlib.createGunzip(), async source => {
    let index = -1;
    let left = 0;
    let handle = null;
    let hash = null;
    const closeFile = async () => {
      if (!handle) return;
      const h = handle;
      handle = null;
      await h.close();
      if (hash.digest('hex') !== files[index].sha256) throw new Error(t('Um arquivo baixado chegou diferente do enviado ({arquivo}).', { arquivo: files[index].caminho }));
    };
    // abre o próximo arquivo com conteúdo; os vazios nascem prontos no caminho
    const nextFile = async () => {
      await closeFile();
      while (++index < files.length) {
        const dest = path.resolve(destDir, files[index].caminho);
        if (!isInside(dest, destDir)) throw new Error(t('A lista de mods da nuvem tem um caminho inválido.'));
        await fsp.mkdir(path.dirname(dest), { recursive: true });
        handle = await fsp.open(dest, 'wx');
        hash = crypto.createHash('sha256');
        left = files[index].tamanho;
        if (left) return true;
        await closeFile();
      }
      return false;
    };
    try {
      let open = await nextFile();
      for await (let chunk of source) {
        while (chunk.length) {
          if (!open) throw new Error(t('O pacote baixado tem mais conteúdo do que a lista de mods declara.'));
          const part = chunk.subarray(0, left);
          await handle.writeFile(part);
          hash.update(part);
          left -= part.length;
          onBytes(part.length);
          chunk = chunk.subarray(part.length);
          if (!left) open = await nextFile();
        }
      }
      if (open) throw new Error(t('O pacote baixado está incompleto.'));
    } finally {
      if (handle) await handle.close().catch(() => {});
    }
  }, { signal });
}

module.exports = {
  PIECE_BYTES, MAX_PIECE_BYTES, SHA_RE, sha256, isSafeRelPath, isSafePathSet, hashFile, contentId, describeMod, packMod, unpackMod
};
