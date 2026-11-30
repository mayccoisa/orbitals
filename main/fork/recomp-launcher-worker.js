'use strict';
// [FORK] Parses RecompLauncher's library.json (~9 MB) off Electron's main thread (recomp-launcher.js).
const { parentPort, workerData } = require('worker_threads');
const { readLibrary } = require('./recomp-launcher');

readLibrary(workerData && workerData.file)
  .then(result => parentPort.postMessage({ result }))
  .catch(e => parentPort.postMessage({ error: e && e.message ? e.message : String(e) }));
