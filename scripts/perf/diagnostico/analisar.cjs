// Lê sonda.json + main.cpuprofile de uma ou mais pastas e resume:
// requires mais caros, tempo de CPU por arquivo em cada fase do boot e o que roda nas travadas.
const fs = require('fs');
const path = require('path');
const pastas = process.argv.slice(2);
const med = a => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : null; };

const porArqReq = {}, fases = {}, trav = {}, marcos = [];
for (const p of pastas) {
  const so = JSON.parse(fs.readFileSync(path.join(p, 'sonda.json'), 'utf8'));
  const pr = JSON.parse(fs.readFileSync(path.join(p, 'main.cpuprofile'), 'utf8'));
  marcos.push(so.marcos);
  for (const r of so.requires) (porArqReq[r.arq] ||= { inc: [], prop: [], prof: r.prof }).inc.push(r.inclusivo), porArqReq[r.arq].prop.push(r.proprio);

  const nos = new Map(pr.nodes.map(n => [n.id, n]));
  const pai = new Map(); for (const x of pr.nodes) for (const c of x.children || []) pai.set(c, x);
  const arqDe = n => { const u = n.callFrame.url || ''; if (!u) return `(${n.callFrame.functionName || 'nativo'})`; const m = u.replace(/\\/g, '/'); const mm = m.match(/\/(main\.js|main\/.*)$/); return mm ? mm[1] : (m.includes('node_modules') ? 'node_modules/' + m.split('node_modules/').pop().split('/')[0] : m.split('/').slice(-2).join('/')); };
  const fimFase = { main: so.marcos.mainJsFim, ready: so.marcos.ready, janela: (so.marcos.janelas || [])[1] || (so.marcos.janelas || [])[0], carga: (so.marcos.didFinishLoad || []).slice(-1)[0], depois: 1e9 };
  const ordem = ['main', 'ready', 'janela', 'carga', 'depois'];
  let ts = pr.startTime;
  for (let i = 0; i < pr.samples.length; i++) {
    ts += pr.timeDeltas[i];
    const ms = (ts - pr.startTime) / 1000 + so.marcos.perfilIni;
    const dur = (pr.timeDeltas[i + 1] || 250) / 1000;
    // atribui a amostra ao quadro do repo mais próximo na pilha (stat, spawn e afins contam para quem chamou)
    let n = nos.get(pr.samples[i]); let a = arqDe(n);
    if (!['(idle)', '(program)', '(garbage collector)'].includes(a)) {
      for (let k = n; k; k = pai.get(k.id)) { const b = arqDe(k); if (b.startsWith('main') || b.startsWith('node_modules')) { a = b; break; } }
    }
    if (a === '(idle)' || a === '(program)' || a === '(garbage collector)') { if (a !== '(garbage collector)') continue; }
    const f = ordem.find(k => fimFase[k] && ms <= fimFase[k]) || 'depois';
    ((fases[f] ||= {})[a] ||= 0); fases[f][a] += dur;
    for (const tv of so.travadas) if (ms <= tv.t && ms >= tv.t - tv.ms) { (trav[a] ||= 0); trav[a] += dur; }
  }
}
const n = pastas.length;
console.log('rodadas:', n);
console.log('marcos (mediana ms desde o início do processo):');
for (const k of ['perfilIni', 'mainJsFim', 'ready']) console.log(' ', k, med(marcos.map(m => m[k])));
console.log('  janelas', JSON.stringify(marcos.map(m => m.janelas)));
console.log('  readyToShow', JSON.stringify(marcos.map(m => m.readyToShow)));
console.log('  didFinishLoad', JSON.stringify(marcos.map(m => m.didFinishLoad)));
console.log('\nrequires mais caros (mediana, ms): inclusivo | próprio | profundidade');
Object.entries(porArqReq).map(([a, v]) => [a, med(v.inc), med(v.prop), v.prof]).sort((x, y) => y[2] - x[2]).slice(0, 30).forEach(r => console.log(`  ${String(r[2]).padStart(6)} ${String(r[1]).padStart(7)}  p${r[3]} ${r[0]}`));
for (const f of ['main', 'ready', 'janela', 'carga', 'depois']) {
  if (!fases[f]) continue;
  const tot = Object.values(fases[f]).reduce((a, b) => a + b, 0) / n;
  console.log(`\nCPU na fase "${f}" (média por rodada ${tot.toFixed(0)} ms):`);
  Object.entries(fases[f]).sort((a, b) => b[1] - a[1]).slice(0, 14).forEach(([a, v]) => console.log(`  ${(v / n).toFixed(1).padStart(7)} ${a}`));
}
console.log('\nCPU dentro das travadas (> 50 ms):');
Object.entries(trav).sort((a, b) => b[1] - a[1]).slice(0, 15).forEach(([a, v]) => console.log(`  ${(v / n).toFixed(1).padStart(7)} ${a}`));
