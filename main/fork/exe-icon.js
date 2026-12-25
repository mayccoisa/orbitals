'use strict';
// [FORK] Extração assíncrona de ícones de executáveis (.exe) + cor dominante para cards sem capa vertical.
// Usa app.getFileIcon(exePath, { size: 'large' }) do Electron (sem PowerShell, sem I/O síncrono no caminho quente).
// Cache em <dataDir>/local-icons/<hash>.png + index.json carregado em memória para leitura síncrona (iconFor).

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const fsx = require('./util/fsx');

const FILE_RE = /^[a-f0-9]{20}\.png$/;
const DEFAULT_ACCENT = '#1d3344';

function hashKey(id) {
  return crypto.createHash('sha1').update(String(id || '')).digest('hex').slice(0, 20);
}

function clampByte(n) {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function toHex(r, g, b) {
  return '#' + [r, g, b].map(v => clampByte(v).toString(16).padStart(2, '0')).join('');
}

// Calcula uma cor de fundo escura e saturada a partir do bitmap RGBA/BGRA do ícone (NativeImage.toBitmap() usa BGRA no Windows).
function dominantColorFromBitmap(buf, { bgr = true } = {}) {
  if (!buf || buf.length < 16) return DEFAULT_ACCENT;
  const totalPixels = Math.floor(buf.length / 4);
  const step = Math.max(1, Math.floor(totalPixels / 1024));
  let rSum = 0, gSum = 0, bSum = 0, wSum = 0;
  let rAll = 0, gAll = 0, bAll = 0, nAll = 0;

  for (let p = 0; p < totalPixels; p += step) {
    const o = p * 4;
    const a = buf[o + 3];
    if (a < 96) continue;
    const r = bgr ? buf[o + 2] : buf[o];
    const g = buf[o + 1];
    const b = bgr ? buf[o] : buf[o + 2];
    rAll += r; gAll += g; bAll += b; nAll++;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max > 0 ? (max - min) / max : 0;
    // Ignora pixels quase pretos ou quase brancos na ponderação vibrante
    if (max < 28 || (min > 228 && sat < 0.12)) continue;
    const w = 0.25 + sat * sat * 2.2;
    rSum += r * w;
    gSum += g * w;
    bSum += b * w;
    wSum += w;
  }

  let r, g, b;
  if (wSum > 0) {
    r = rSum / wSum;
    g = gSum / wSum;
    b = bSum / wSum;
  } else if (nAll > 0) {
    r = rAll / nAll;
    g = gAll / nAll;
    b = bAll / nAll;
  } else {
    return DEFAULT_ACCENT;
  }

  // Normaliza luminosidade para uma faixa confortável de fundo escuro de card (não estoura nem vira preto puro)
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const targetLum = Math.max(38, Math.min(82, lum * 0.45 + 24));
  const scale = lum > 1 ? targetLum / lum : 1;
  return toHex(r * scale, g * scale, b * scale);
}

function createExeIconManager({ dataDir, getFileIcon = null, waitIdle = () => null, onExtracted = () => {}, shelfDelayMs = 300, log = () => {} } = {}) {
  const dir = dataDir ? path.join(dataDir, 'local-icons') : '';
  const indexFile = dir ? path.join(dir, 'index.json') : '';
  const logf = (...a) => { try { log('[fork:exe-icon]', ...a); } catch { /* logger failed */ } };

  let items = Object.create(null);
  let writeChain = Promise.resolve();
  const inFlight = new Map();

  function loadSync() {
    if (!indexFile) return;
    try {
      if (!fs.existsSync(indexFile)) return;
      const raw = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
      const src = raw && raw.items && typeof raw.items === 'object' ? raw.items : {};
      for (const [k, v] of Object.entries(src)) {
        if (!v || typeof v !== 'object' || !FILE_RE.test(String(v.f || ''))) continue;
        items[k] = {
          f: String(v.f),
          accent: /^#[0-9a-f]{6}$/i.test(String(v.accent || '')) ? String(v.accent) : DEFAULT_ACCENT,
          at: Number(v.at) || 0
        };
      }
    } catch (e) {
      logf('index load failed:', e.message);
    }
  }
  loadSync();

  function persistAsync() {
    if (!indexFile) return Promise.resolve();
    const snap = { items: { ...items } };
    writeChain = writeChain.then(async () => {
      await fsp.mkdir(dir, { recursive: true });
      await fsx.writeJsonAtomic(indexFile, snap, false);
    }).catch(e => logf('index save failed:', e.message));
    return writeChain;
  }

  function iconFor(gameId) {
    if (!dir || !gameId) return null;
    const it = items[String(gameId)];
    if (!it || !it.f) return null;
    return {
      filePath: path.join(dir, it.f),
      accent: it.accent || DEFAULT_ACCENT
    };
  }

  async function extractForGame(gameId, exePath, { force = false } = {}) {
    const id = String(gameId || '').trim();
    const exe = String(exePath || '').trim();
    if (!dir || !id || !exe || typeof getFileIcon !== 'function') return null;

    if (!force && items[id]) {
      const existing = path.join(dir, items[id].f);
      if (await fsx.isFile(existing)) {
        return { filePath: existing, accent: items[id].accent || DEFAULT_ACCENT };
      }
    }

    if (inFlight.has(id)) return inFlight.get(id);

    const job = (async () => {
      try {
        if (!(await fsx.isFile(exe))) return null;
        const img = await getFileIcon(exe, { size: 'large' });
        if (!img || (typeof img.isEmpty === 'function' && img.isEmpty())) return null;
        const png = typeof img.toPNG === 'function' ? img.toPNG() : null;
        if (!png || !png.length) return null;

        let accent = DEFAULT_ACCENT;
        if (typeof img.toBitmap === 'function') {
          try {
            const bmp = img.toBitmap();
            accent = dominantColorFromBitmap(bmp, { bgr: process.platform === 'win32' });
          } catch (e) {
            logf('dominantColor failed:', e.message);
          }
        }

        const fileName = `${hashKey(id)}.png`;
        const dest = path.join(dir, fileName);
        await fsp.mkdir(dir, { recursive: true });
        const tmp = `${dest}.tmp`;
        await fsp.writeFile(tmp, png);
        await fsp.rename(tmp, dest);

        items[id] = { f: fileName, accent, at: Date.now() };
        await persistAsync();
        return { filePath: dest, accent };
      } catch (e) {
        logf('extract failed for', id, ':', e.message);
        return null;
      } finally {
        inFlight.delete(id);
      }
    })();

    inFlight.set(id, job);
    return job;
  }

  // Para a estante: responde na hora, da memória. Jogo sem ícone entra numa fila que roda com o app parado, e a estante é
  // avisada uma vez no fim. O disco do jogo nunca é lido aqui: um HD ocupado levou 0,6 s por jogo (25/12/2026).
  const asked = new Set();
  let queue = [], timer = null;
  function shelfIcon(game) {
    const known = iconFor(game && game.id);
    if (known) return known.filePath;
    if (!game || !game.id || !game.exe || asked.has(game.id) || typeof getFileIcon !== 'function') return null;
    asked.add(game.id); // uma tentativa por sessão: programa que sumiu não é procurado a cada montagem
    queue.push({ id: game.id, exe: game.exe });
    if (!timer) { timer = setTimeout(fillShelf, shelfDelayMs); if (timer.unref) timer.unref(); }
    return null;
  }
  async function fillShelf() {
    timer = null;
    const games = queue;
    queue = [];
    try {
      await waitIdle();
      await ensureIconsForGames(games);
      const got = games.filter(g => iconFor(g.id)).length; // outra fila pode ter extraído antes desta
      if (got) onExtracted(got);
    } catch (e) { logf('shelf icons failed:', e.message); }
  }

  // Dois por vez: o Node tem 4 linhas para disco, e um HD lento ocupando todas para o resto do app
  async function ensureIconsForGames(games, { concurrency = 2 } = {}) {
    if (!Array.isArray(games) || !games.length || typeof getFileIcon !== 'function') return { extracted: 0 };
    const missing = games.filter(g => g && g.id && g.exe && !items[String(g.id)]);
    if (!missing.length) return { extracted: 0 };
    let extracted = 0;
    await fsx.mapLimit(missing, concurrency, async g => {
      const r = await extractForGame(g.id, g.exe);
      if (r) extracted++;
    });
    return { extracted };
  }

  return {
    dir,
    iconFor,
    shelfIcon,
    extractForGame,
    ensureIconsForGames,
    flush: () => writeChain,
    _internal: { dominantColorFromBitmap, hashKey, DEFAULT_ACCENT }
  };
}

module.exports = { createExeIconManager, dominantColorFromBitmap, DEFAULT_ACCENT };
