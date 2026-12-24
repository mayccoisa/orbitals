'use strict';
// [FORK] Procura os jogos das lojas (main/pcgames.js) fora do processo principal. Quem chama é o pc-scan.js.
const { parentPort, workerData } = require('worker_threads');
const pcgames = require('../pcgames');

const { dataDir, jobs } = workerData;
pcgames.init(dataDir, (...a) => parentPort.postMessage({ log: a.map(String) }));
(async () => {
  const out = {};
  await Promise.all(jobs.map(async ([name, fn, ...args]) => {
    try { out[name] = await pcgames[fn](...args); } catch (e) { out[name] = null; parentPort.postMessage({ log: ['PC library', name, e && e.message] }); }
  }));
  parentPort.postMessage({ out });
})();
