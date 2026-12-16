// Mostra o que acontece (qualquer thread do renderer do index.html) durante a maior RunTask sem filhos.
const fs = require('fs');
for (const f of process.argv.slice(2)) {
  let t = fs.readFileSync(f, 'utf8').trim(); if (!t.endsWith('}')) t = t.replace(/,\s*$/, '') + ']}';
  const ev = JSON.parse(t).traceEvents; const fcp = ev.find(e => e.name === 'firstContentfulPaint');
  const pid = fcp.pid; const nav = ev.find(e => e.pid === pid && e.name === 'DocumentLoader::CommitNavigation');
  const tid = ev.find(e => e.pid === pid && e.name === 'thread_name' && e.args.name === 'CrRendererMain').tid;
  const nomesT = Object.fromEntries(ev.filter(e => e.name === 'thread_name').map(e => [e.pid + ':' + e.tid, e.args.name]));
  const xs = ev.filter(e => e.pid === pid && e.tid === tid && e.ph === 'X' && e.dur > 0 && e.ts >= nav.ts - 2e6 && e.ts <= fcp.ts).sort((a, b) => a.ts - b.ts || b.dur - a.dur);
  const st = []; for (const e of xs) { while (st.length && st[st.length - 1].ts + st[st.length - 1].dur <= e.ts) st.pop(); e.self = e.dur; if (st.length) st[st.length - 1].self -= e.dur; st.push(e); }
  const top = xs.filter(e => e.dur > 100000).sort((a, b) => b.self - a.self).slice(0, 3);
  console.log('==', f.split(/[\\/]/).slice(-2).join('/'), 'nav->fcp', ((fcp.ts - nav.ts) / 1000).toFixed(0));
  for (const L of top) {
    console.log(`  ${L.name} em ${((L.ts - nav.ts) / 1000).toFixed(0)} ms, dur ${(L.dur / 1000).toFixed(0)}, próprio ${(L.self / 1000).toFixed(0)}`, JSON.stringify(L.args).slice(0, 200));
    const dentro = ev.filter(e => e.ts >= L.ts && e.ts <= L.ts + L.dur && e.pid === pid && e !== L);
    const cont = {}; for (const e of dentro) { const k = (nomesT[e.pid + ':' + e.tid] || e.tid) + ' | ' + e.name; cont[k] = (cont[k] || 0) + (e.dur ? e.dur / 1000 : 0.001); }
    Object.entries(cont).sort((a, b) => b[1] - a[1]).slice(0, 14).forEach(([k, v]) => console.log('     ', v.toFixed(1).padStart(7), k));
    // e no processo do navegador (main), o que acontece no mesmo intervalo
    const brow = ev.filter(e => e.ts >= L.ts && e.ts <= L.ts + L.dur && e.pid !== pid && e.ph === 'X' && e.dur > 20000);
    const cb = {}; for (const e of brow) { const k = 'pid ' + e.pid + ' ' + (nomesT[e.pid + ':' + e.tid] || e.tid) + ' | ' + e.name; cb[k] = (cb[k] || 0) + e.dur / 1000; }
    Object.entries(cb).sort((a, b) => b[1] - a[1]).slice(0, 8).forEach(([k, v]) => console.log('   outro processo', v.toFixed(1).padStart(7), k));
  }
}
