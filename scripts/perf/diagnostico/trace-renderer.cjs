// Quebra o tempo da thread principal do renderer do index.html, do início da navegação à 1ª pintura.
// Uso: node trace-renderer.cjs <trace.json>...
const fs = require('fs');
const tot = {}, porUrl = {}, janelas = [];
for (const f of process.argv.slice(2)) {
  let txt = fs.readFileSync(f, 'utf8').trim();
  if (!txt.endsWith(']') && !txt.endsWith('}')) txt = txt.replace(/,\s*$/, '') + ']}';
  const j = JSON.parse(txt); const ev = j.traceEvents || j;
  // processo do index.html: o que tem navigationStart com url do index
  const fcp0 = ev.find(e => e.name === 'firstContentfulPaint'); const nav = fcp0 && ev.find(e => e.pid === fcp0.pid && e.name === 'DocumentLoader::CommitNavigation');
  if (!nav) { console.log(f, ': sem navigationStart do index.html'); continue; }
  const pid = nav.pid;
  const main = ev.find(e => e.pid === pid && e.name === 'thread_name' && e.args && e.args.name === 'CrRendererMain');
  const tid = main ? main.tid : nav.tid;
  const fcp = ev.find(e => e.pid === pid && e.name === 'firstContentfulPaint');
  const fim = fcp ? fcp.ts : nav.ts + 3e6;
  janelas.push(((fim - nav.ts) / 1000).toFixed(0));
  // eventos de topo (sem pai na mesma thread) dentro da janela
  const xs = ev.filter(e => e.pid === pid && e.tid === tid && e.ph === 'X' && e.ts >= nav.ts && e.ts <= fim && e.dur > 0).sort((a, b) => a.ts - b.ts);
  let fimTopo = 0, ocupado = 0;
  for (const e of xs) {
    if (e.ts >= fimTopo) { // de topo
      fimTopo = e.ts + e.dur; ocupado += e.dur;
      // desce um nível para dar nome ao trabalho de verdade dentro de RunTask
    }
    const nome = e.name;
    if (['RunTask', 'ThreadControllerImpl::RunTask', 'TaskQueueManager::ProcessTaskFromWorkQueue'].includes(nome)) continue;
    tot[nome] = (tot[nome] || 0) + e.dur / 1000;
    const u = e.args && (e.args.data && (e.args.data.url || e.args.data.styleSheetUrl) || e.args.url || e.args.fileName);
    if (u && ['EvaluateScript', 'v8.compile', 'v8.parseOnBackground', 'ParseAuthorStyleSheet', 'v8.run', 'v8.compileModule'].includes(nome)) {
      const k = nome + ' ' + String(u).split('/renderer/').pop();
      porUrl[k] = (porUrl[k] || 0) + e.dur / 1000;
    }
  }
  tot['= thread ocupada (topo)'] = (tot['= thread ocupada (topo)'] || 0) + ocupado / 1000;
}
const n = janelas.length || 1;
console.log('navegação até a 1ª pintura (ms):', janelas.join(', '));
console.log('\npor tipo de evento (média por rodada, ms; eventos aninhados somam mais de uma vez):');
Object.entries(tot).sort((a, b) => b[1] - a[1]).slice(0, 25).forEach(([k, v]) => console.log(`  ${(v / n).toFixed(1).padStart(8)} ${k}`));
console.log('\npor arquivo (média, ms):');
Object.entries(porUrl).sort((a, b) => b[1] - a[1]).slice(0, 25).forEach(([k, v]) => console.log(`  ${(v / n).toFixed(1).padStart(8)} ${k}`));
