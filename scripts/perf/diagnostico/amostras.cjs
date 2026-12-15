// Agrega as amostras do v8.cpu_profiler do renderer do index.html entre o commit e a 1ª pintura.
const fs = require('fs');
const R = {}, F = {}; let N = 0;
for (const f of process.argv.slice(2)) {
  let t = fs.readFileSync(f, 'utf8').trim(); if (!t.endsWith('}')) t = t.replace(/,\s*$/, '') + ']}';
  const ev = JSON.parse(t).traceEvents;
  const fcp = ev.find(e => e.name === 'firstContentfulPaint');
  const nav = ev.find(e => e.pid === fcp.pid && e.name === 'DocumentLoader::CommitNavigation');
  const tid = ev.find(e => e.pid === fcp.pid && e.name === 'thread_name' && e.args.name === 'CrRendererMain').tid;
  N++;
  const prof = ev.find(e => e.pid === fcp.pid && e.name === 'Profile');
  let ts = prof ? prof.args.data.startTime : 0;
  const nodes = new Map(), pai = new Map();
  for (const c of ev.filter(e => e.pid === fcp.pid && e.name === 'ProfileChunk')) {
    const d = c.args.data; const cp = d.cpuProfile || {};
    for (const n of cp.nodes || []) { nodes.set(n.id, n); if (n.parent) pai.set(n.id, n.parent); }
    const s = cp.samples || [], dl = d.timeDeltas || [];
    for (let i = 0; i < s.length; i++) {
      ts += dl[i];
      if (ts < nav.ts || ts > fcp.ts) continue;
      const n = nodes.get(s[i]); if (!n) continue;
      const fr = n.callFrame; const nome = fr.functionName || '(anon)';
      if (nome === '(idle)') continue;
      let url = fr.url || '';
      if (!url) for (let k = pai.get(n.id); k; k = pai.get(k)) { const u = nodes.get(k).callFrame.url; if (u) { url = u + ' (via)'; break; } }
      const arq = String(url).split('/renderer/').pop().split('/').slice(-3).join('/') || '(sem arquivo)';
      R[arq] = (R[arq] || 0) + (dl[i + 1] || 100) / 1000;
      const k2 = nome + ' @ ' + arq; F[k2] = (F[k2] || 0) + (dl[i + 1] || 100) / 1000;
    }
  }
}
console.log('por arquivo (ms por rodada):');
Object.entries(R).sort((a, b) => b[1] - a[1]).slice(0, 20).forEach(([k, v]) => console.log((v / N).toFixed(1).padStart(8), k));
console.log('\npor função:');
Object.entries(F).sort((a, b) => b[1] - a[1]).slice(0, 25).forEach(([k, v]) => console.log((v / N).toFixed(1).padStart(8), k));
