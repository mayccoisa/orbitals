'use strict';
// [FORK] Print tirado por outro programa (botão do ROG Ally pelo Armoury Crate, Barra de Jogos, Win+PrtSc): o Orbitals só
// ficava sabendo ao organizar a pasta, depois do jogo. Aqui ele vigia as pastas dos prints e avisa na hora.
// Custo: um vigia nativo por pasta, sem varrer nada; um arquivo só é olhado quando o Windows diz que ele mudou.
const fs = require('fs');
const path = require('path');

const FRESH_MS = 20000; // arquivo antigo copiado para a pasta não é print novo
const OWN_MS = 60000;

function createCaptureWatch({
  getFolders, isImage, onShot, log = () => {}, wake = null, // wake: acorda o disco fora da thread principal antes de conferir e vigiar
  watchImpl = (dir, cb) => fs.watch(dir, { persistent: false }, cb),
  stat = f => fs.promises.stat(f),
  wait = ms => new Promise(r => setTimeout(r, ms)),
  now = () => Date.now()
}) {
  const watchers = new Map(); // pasta -> FSWatcher
  const seen = new Map(); // arquivo -> quando foi avisado, ou ignorado por ser do próprio Orbitals
  let stopped = false;
  const key = f => path.resolve(String(f)).toLowerCase();

  function ignore(file) {
    for (const [k, at] of seen) if (now() - at > OWN_MS) seen.delete(k);
    seen.set(key(file), now());
  }

  async function changed(dir, name) {
    if (stopped || !name || !isImage(String(name))) return;
    const file = path.join(dir, path.basename(String(name)));
    if (seen.has(key(file))) return;
    ignore(file); // o Windows avisa várias vezes por arquivo: vale a primeira
    let last = -1;
    for (let i = 0; i < 20; i++) {
      let st;
      try { st = await stat(file); } catch (e) { if (e.code !== 'ENOENT') log('[fork:capture-watch]', e.message); seen.delete(key(file)); return; } // saiu da pasta (organizado ou apagado)
      if (!st.isFile() || now() - Math.max(st.mtimeMs, st.birthtimeMs || 0) > FRESH_MS) return;
      if (st.size > 0 && st.size === last) break; // terminou de ser escrito
      last = st.size;
      await wait(120);
    }
    if (wake) await wake();
    if (!stopped) onShot(file);
  }

  // Chamado ao abrir, ao começar um jogo e ao trocar as pastas: a do Windows só nasce com o primeiro print.
  // HD em repouso segura o fs.watch e a conferência da pasta por segundos: com `wake`, a espera acontece antes, em paralelo.
  function sync() {
    if (stopped) return;
    if (!wake) { attach(); return; }
    wake().then(attach).catch(e => log('[fork:capture-watch]', e.message));
  }
  function attach() {
    if (stopped) return;
    const wanted = new Map((getFolders() || []).filter(Boolean).map(d => [key(d), d]));
    for (const [k, w] of watchers) if (!wanted.has(k)) { watchers.delete(k); w.close(); }
    for (const [k, dir] of wanted) {
      if (watchers.has(k)) continue;
      try {
        const w = watchImpl(dir, (_ev, name) => { changed(dir, name).catch(e => log('[fork:capture-watch]', e.message)); });
        w.on('error', e => { log('[fork:capture-watch] pasta deixou de ser vigiada:', e.message); watchers.delete(k); w.close(); });
        watchers.set(k, w);
      } catch (e) { if (e.code !== 'ENOENT') log('[fork:capture-watch] não deu para vigiar:', e.message); }
    }
  }

  function dispose() { stopped = true; for (const w of watchers.values()) w.close(); watchers.clear(); }
  return { sync, ignore, dispose };
}

module.exports = { createCaptureWatch };
