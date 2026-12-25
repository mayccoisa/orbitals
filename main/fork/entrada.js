'use strict';
// [FORK] Entrada do processo principal (package.json "main"). Liga o cache de compilação do Node antes de
// carregar o main.js: a partir da 2ª abertura o V8 reaproveita o código já compilado do main.js, do main/ e das
// dependências, em vez de compilar tudo de novo a cada boot. Também tira o main.js (356 KB) do carregador ESM
// do Electron, que analisava o arquivo inteiro só para achar exportações. Boot em estágios, fatia 2
// (docs/BOOT-ESTAGIOS-ANALISE.md).
const Module = require('module');
const os = require('os');
const path = require('path');

let cacheLigado = false;
try {
  if (typeof Module.enableCompileCache === 'function') {
    // Fora da pasta de dados: é descartável, o Node confere a versão e o conteúdo de cada arquivo antes de usar.
    const r = Module.enableCompileCache(path.join(os.tmpdir(), 'orbitals-compile-cache'));
    cacheLigado = !!(r && (r.status === Module.constants.compileCacheStatus.ENABLED || r.status === Module.constants.compileCacheStatus.ALREADY_ENABLED));
    // o log do fork ainda não existe aqui: o init do fork registra este estado em boxshelf.log
    global.FORK_COMPILE_CACHE = { ligado: cacheLigado, pasta: (r && r.directory) || '', msg: (r && r.message) || '' };
    if (!cacheLigado && r && r.message) console.warn('[fork:entrada] cache de compilação desligado:', r.message);
  }
} catch (e) { console.warn('[fork:entrada] cache de compilação desligado:', e && e.message); }

// Antes do main.js, para valer em todo programa aberto pelo app: ele não herda o vigia de falhas do Orbitals.
try { require('./util/crashpad-env').install(); } catch (e) { console.warn('[fork:entrada] vigia de falhas segue herdado:', e && e.message); }

// Aberto por um jogo Web (--web-game=<id>): só a janela do jogo, sem o main.js.
const jogoWeb = process.argv.some(a => a.startsWith('--web-game='));
if (jogoWeb) { if (!require('./web-game-host').run()) require('electron').app.exit(1); } else require('../../main.js');

// O Node grava o cache na saída do processo, que o Electron nem sempre deixa rodar: grava também depois do boot
// (5 s) e depois dos módulos carregados sob demanda (60 s).
if (cacheLigado && typeof Module.flushCompileCache === 'function') {
  const gravar = () => { try { Module.flushCompileCache(); } catch (e) { console.warn('[fork:entrada] cache de compilação não gravado:', e && e.message); } };
  setTimeout(gravar, 5000).unref();
  setTimeout(gravar, 60000).unref();
}
