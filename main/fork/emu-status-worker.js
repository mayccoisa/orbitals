'use strict';
// [FORK] As mesmas leituras do upstream (emusetup.js, racores.js) fora do processo principal. Quem chama é o emu-status.js.
const fs = require('fs');
const path = require('path');
const { parentPort, workerData } = require('worker_threads');
const emucfg = require('../emucfg');
const emusetup = require('../emusetup');
const racores = require('../racores');

const { exe, systemId, raCore, romDirs, dataDir, appRoot, documents } = workerData;
const log = (...a) => parentPort.postMessage({ log: a.map(String) });
emucfg.useDocuments(documents); // a thread não alcança o Electron, que sabe onde está a pasta Documentos
emusetup.init({ log, dataDir, appRoot });
racores.init({ log });

(async () => {
  const status = emusetup.status(exe), sharedBios = emusetup.sharedBiosDir(), own = status.biosDir || '';
  let core = null, bios = null;
  if (status.kind === 'retroarch' && raCore) {
    core = [racores.coreFile(exe, raCore), path.join(path.dirname(exe), 'cores', raCore + '_libretro.dll')].some(f => fs.existsSync(f));
    try { bios = await racores.bios(systemId, [own, sharedBios, ...(systemId === 'neogeo' ? romDirs : [])]); }
    catch (e) { log('[fork:emu-status] BIOS', systemId, e.message); }
  } else if (status.kind === 'duckstation' || status.kind === 'pcsx2') {
    const re = status.kind === 'pcsx2' ? /^(scph|ps2|bios).*\.bin$/i : /\.bin$/i;
    let ok = false;
    try { ok = !!own && fs.readdirSync(own).some(n => re.test(n)); }
    catch (e) { if (e.code !== 'ENOENT') log('[fork:emu-status] BIOS', systemId, e.message); }
    bios = { need: 'any', ok, files: [], dir: own };
  }
  if (bios) bios.dir = bios.dir || own || sharedBios;
  parentPort.postMessage({ out: { status, core, bios, sharedBios } });
})().catch(e => parentPort.postMessage({ error: e.message }));
