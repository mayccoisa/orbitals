'use strict';
const { t } = require('./i18n');
// [FORK] Manuais locais e memória de leitura por jogo (docs/MANUAL-PERFIL-PLAN.md).
// Cobre qualquer jogo (Emuladores + PC Steam/Epic/GOG/Locais/Recomp) armazenando PDF ou páginas
// de imagem em <userData>/manuals/<gameFolderKey>/ e progresso em manuals-progress.json.
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const fsx = require('./util/fsx');
const { isInside } = require('./util/safe-path');

const MAX_PDF_BYTES = 250 * 1024 * 1024;
const MAX_IMAGE_PAGES = 400;
const MAX_PROGRESS_PAGES = 5000;
const IMAGE_EXT_RE = /\.(jpe?g|png|webp)$/i;
const naturalCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const naturalCompare = (a, b) => naturalCollator.compare(String(a || ''), String(b || ''));

function gameFolderKey(gameId) {
  const raw = String(gameId || '').trim();
  if (!raw) throw new Error('Jogo inválido.');
  const slug = raw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'game';
  const hash = crypto.createHash('sha1').update(raw).digest('hex').slice(0, 10);
  return `${slug}-${hash}`;
}

function clampInt(val, min, max) {
  const n = Math.round(Number(val) || 0);
  return Math.max(min, Math.min(max, n));
}

function createGameManualsManager({ dataDir, fileUrl = p => p, openDialog = null, getWin = () => null, invalidateRoots = null, log = () => {}, now = Date.now } = {}) {
  const manualsDir = path.join(dataDir, 'manuals');
  const progressFile = path.join(dataDir, 'manuals-progress.json');
  const logf = (...a) => { try { log('[fork:game-manuals]', ...a); } catch (e) { void e; } };

  let progressCache = null;
  let progressLoad = null;
  let writing = Promise.resolve();

  function targetDirFor(gameId) {
    const key = gameFolderKey(gameId);
    const dir = path.resolve(manualsDir, key);
    if (!isInside(dir, manualsDir)) throw new Error('Pasta de destino fora da raiz de manuais.');
    return dir;
  }

  async function loadProgress() {
    if (progressCache) return progressCache;
    if (!progressLoad) {
      progressLoad = (async () => {
        const raw = await fsx.readJson(progressFile, null);
        const pages = {};
        if (raw && typeof raw === 'object' && raw.pages && typeof raw.pages === 'object') {
          for (const [id, entry] of Object.entries(raw.pages)) {
            if (!id || !entry || typeof entry !== 'object') continue;
            pages[id] = {
              page: clampInt(entry.page, 0, MAX_PROGRESS_PAGES - 1),
              total: clampInt(entry.total, 0, MAX_PROGRESS_PAGES),
              updatedAt: Number(entry.updatedAt) || 0
            };
          }
        }
        progressCache = { version: 1, pages };
        return progressCache;
      })().finally(() => { progressLoad = null; });
    }
    return progressLoad;
  }

  function saveProgress(snap) {
    writing = writing
      .then(() => fsx.writeJsonAtomic(progressFile, snap, true))
      .catch(e => logf('manuals-progress.json não gravado:', e.message));
    return writing;
  }

  async function get(gameId) {
    const id = String(gameId || '').trim();
    if (!id) return { ok: true, gameId: '', custom: null, progress: null };

    const dir = targetDirFor(id);
    const [progState, meta] = await Promise.all([
      loadProgress(),
      fsx.readJson(path.join(dir, 'meta.json'), null)
    ]);

    let custom = null;
    if (meta && typeof meta === 'object') {
      if (meta.kind === 'images' && Array.isArray(meta.files) && meta.files.length) {
        const pages = [];
        for (const f of meta.files) {
          const name = path.basename(String(f || ''));
          if (!name || !IMAGE_EXT_RE.test(name)) continue;
          const full = path.join(dir, name);
          if (!isInside(full, dir)) continue;
          pages.push(fileUrl(full));
        }
        if (pages.length) {
          custom = {
            kind: 'images',
            pages,
            pageCount: pages.length,
            sourceName: String(meta.sourceName || ''),
            importedAt: Number(meta.importedAt) || 0
          };
        }
      } else if (meta.kind === 'pdf' && meta.pdfFile) {
        const pdfName = path.basename(String(meta.pdfFile));
        const full = path.join(dir, pdfName);
        if (isInside(full, dir) && (await fsx.isFile(full))) {
          custom = {
            kind: 'pdf',
            pdfUrl: fileUrl(full),
            pageCount: clampInt(meta.pageCount, 0, MAX_PROGRESS_PAGES),
            sourceName: String(meta.sourceName || ''),
            importedAt: Number(meta.importedAt) || 0
          };
        }
      }
    }

    const p = progState.pages[id] || null;
    return { ok: true, gameId: id, custom, progress: p ? { ...p } : null };
  }

  async function setProgress({ gameId, page, total } = {}) {
    const id = String(gameId || '').trim();
    if (!id) throw new Error('Jogo inválido.');
    const state = await loadProgress();
    const cleanTotal = clampInt(total, 0, MAX_PROGRESS_PAGES);
    const maxPage = cleanTotal > 0 ? cleanTotal - 1 : MAX_PROGRESS_PAGES - 1;
    const cleanPage = clampInt(page, 0, maxPage);
    state.pages[id] = { page: cleanPage, total: cleanTotal, updatedAt: now() };
    await saveProgress(JSON.parse(JSON.stringify(state)));
    return { ok: true, progress: { ...state.pages[id] } };
  }

  async function pickSource(mode) {
    if (typeof openDialog !== 'function') throw new Error('Seletor de arquivos indisponível.');
    const win = typeof getWin === 'function' ? getWin() : null;
    const opts = mode === 'folder'
      ? { title: t('Escolha a pasta com as páginas do manual'), properties: ['openDirectory'] }
      : { title: 'Escolha o PDF do manual do jogo', properties: ['openFile'], filters: [{ name: 'Manual em PDF', extensions: ['pdf'] }] };
    const r = await openDialog(win || undefined, opts);
    if (!r || r.canceled || !Array.isArray(r.filePaths) || !r.filePaths[0]) return '';
    return String(r.filePaths[0]);
  }

  async function importLocal({ gameId, mode = 'pdf', sourcePath = '' } = {}) {
    const id = String(gameId || '').trim();
    if (!id) throw new Error('Jogo inválido.');
    const cleanMode = mode === 'folder' ? 'folder' : 'pdf';
    const src = String(sourcePath || '').trim() || (await pickSource(cleanMode));
    if (!src) return { ok: false, canceled: true };

    const st = await fsx.statOrNull(src);
    if (!st) throw new Error('Arquivo ou pasta não encontrado.');

    const targetDir = targetDirFor(id);

    if (cleanMode === 'pdf') {
      if (!st.isFile() || !/\.pdf$/i.test(src)) throw new Error('Selecione um arquivo .pdf válido.');
      if (st.size <= 0 || st.size > MAX_PDF_BYTES) throw new Error('O PDF precisa ter entre 1 byte e 250 MB.');

      await fsp.rm(targetDir, { recursive: true, force: true });
      await fsp.mkdir(targetDir, { recursive: true });
      const destPdf = path.join(targetDir, 'manual.pdf');
      await fsx.copyVerified(src, destPdf);
      await fsx.writeJsonAtomic(path.join(targetDir, 'meta.json'), {
        kind: 'pdf',
        pdfFile: 'manual.pdf',
        sourceName: path.basename(src),
        importedAt: now()
      }, true);
    } else {
      if (!st.isDirectory()) throw new Error('Selecione uma pasta válida com imagens.');
      const ents = await fsp.readdir(src, { withFileTypes: true });
      const imgs = ents
        .filter(e => e.isFile() && IMAGE_EXT_RE.test(e.name))
        .map(e => e.name)
        .sort(naturalCompare)
        .slice(0, MAX_IMAGE_PAGES);
      if (!imgs.length) throw new Error('Nenhuma imagem (.jpg, .png ou .webp) encontrada nesta pasta.');

      await fsp.rm(targetDir, { recursive: true, force: true });
      await fsp.mkdir(targetDir, { recursive: true });
      const files = [];
      await fsx.mapLimit(imgs, 6, async (name, idx) => {
        const ext = path.extname(name).toLowerCase();
        const destName = `page-${String(idx + 1).padStart(3, '0')}${ext}`;
        files[idx] = destName;
        await fsx.copyVerified(path.join(src, name), path.join(targetDir, destName));
      });
      await fsx.writeJsonAtomic(path.join(targetDir, 'meta.json'), {
        kind: 'images',
        files,
        pageCount: files.length,
        sourceName: path.basename(src),
        importedAt: now()
      }, true);
    }

    const progState = await loadProgress();
    delete progState.pages[id];
    await saveProgress(JSON.parse(JSON.stringify(progState)));
    if (typeof invalidateRoots === 'function') {
      try { invalidateRoots(); } catch (e) { logf('invalidateRoots falhou:', e.message); }
    }
    logf('manual importado:', id, cleanMode, path.basename(src));
    return get(id);
  }

  async function removeLocal(gameId) {
    const id = String(gameId || '').trim();
    if (!id) throw new Error('Jogo inválido.');
    const targetDir = targetDirFor(id);
    await fsp.rm(targetDir, { recursive: true, force: true });
    const progState = await loadProgress();
    if (progState.pages[id]) {
      delete progState.pages[id];
      await saveProgress(JSON.parse(JSON.stringify(progState)));
    }
    logf('manual local removido:', id);
    return get(id);
  }

  return {
    dir: manualsDir,
    get,
    setProgress,
    importLocal,
    removeLocal,
    flush: () => writing
  };
}

module.exports = { createGameManualsManager, gameFolderKey, naturalCompare };
