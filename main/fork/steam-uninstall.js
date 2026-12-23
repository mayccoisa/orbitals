'use strict';
// [FORK] Desinstalar jogo da Steam. O Orbitals não apaga arquivo nenhum: manda a Steam desinstalar (steam://uninstall,
// que abre a confirmação dela) e espera o appmanifest do jogo sumir para avisar e reler a Biblioteca.

const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const { steamRoot, probeLibraries } = require('../steam');

const APPID_RE = /^\d{1,10}$/;
const PADRAO = process.platform === 'win32'
  ? ['C:\\Program Files (x86)\\Steam', 'C:\\Program Files\\Steam']
  : [path.join(os.homedir(), '.local', 'share', 'Steam'), path.join(os.homedir(), '.steam', 'steam')];
const ESPERA_MS = 15 * 60 * 1000; // confirmação esquecida na tela: depois disso ninguém espera mais

const existe = p => fsp.access(p).then(() => true, e => (e.code === 'ENOENT' ? false : null)); // null: não deu para saber

function createSteamUninstall({ getSteamPath = () => '', openExternal, onDone = () => {}, log = () => {}, cadaMs = 2000, esperaMs = ESPERA_MS, libraries = probeLibraries } = {}) {
  const pendentes = new Map(); // appid -> { manifest, ate }
  let timer = null, olhando = false;

  async function acharManifest(appid) {
    const raiz = steamRoot(getSteamPath()) || PADRAO.map(steamRoot).find(Boolean);
    if (!raiz) return null;
    for (const lib of await libraries(raiz, { log, timeout: 4000 })) {
      const m = path.join(lib, 'steamapps', `appmanifest_${appid}.acf`);
      if (await existe(m)) return m;
    }
    return null;
  }

  async function olhar() {
    if (olhando) return;
    olhando = true;
    try {
      for (const [appid, p] of [...pendentes]) {
        // a pasta da Steam tem de estar lá: HD desligado não é jogo desinstalado
        if (await existe(p.manifest) === false && await existe(path.dirname(p.manifest))) {
          if (!p.sumiu) { p.sumiu = true; continue; } // a Steam pode estar regravando o arquivo: confere na próxima volta
          pendentes.delete(appid);
          if (await acharManifest(appid)) continue; // só mudou de biblioteca
          try { onDone({ appid, gameId: 'steam-' + appid }); } catch (e) { log('[fork:steam-uninstall] aviso falhou:', e.message); }
        } else { p.sumiu = false; if (Date.now() > p.ate) pendentes.delete(appid); }
      }
    } finally {
      olhando = false;
      if (!pendentes.size) parar();
    }
  }

  function parar() { clearInterval(timer); timer = null; }

  async function uninstall(appid) {
    const id = String(appid || '').trim();
    if (!APPID_RE.test(id)) throw new Error('AppID Steam inválido.');
    const manifest = await acharManifest(id);
    if (!manifest) return { ok: false, reason: 'nao_instalado' };
    await openExternal('steam://uninstall/' + id);
    pendentes.set(id, { manifest, ate: Date.now() + esperaMs });
    if (!timer) { timer = setInterval(() => { olhar().catch(e => log('[fork:steam-uninstall] conferir:', e.message)); }, cadaMs); if (timer.unref) timer.unref(); }
    return { ok: true };
  }

  return { uninstall, dispose() { pendentes.clear(); parar(); } };
}

module.exports = { createSteamUninstall };
