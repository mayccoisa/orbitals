const fs = require('fs'); const mn = a => a.reduce((x, y) => y < x ? y : x, Infinity);
for (const f of process.argv.slice(2)) { let t = fs.readFileSync(f, 'utf8').trim(); if (!t.endsWith('}')) t = t.replace(/,\s*$/, '') + ']}'; const ev = JSON.parse(t).traceEvents;
  const t0 = mn(ev.filter(e => e.ts > 0).map(e => e.ts)); const r = x => ((x - t0) / 1000).toFixed(0);
  const g = ev.find(e => e.name === 'gpu::GpuInit::InitializeAndStartSandbox'); const ci = ev.find(e => e.name === 'gpu_info_collector::CollectBasicGraphicsInfo'); const egl = ev.find(e => e.name === 'eglInitializeFn display');
  const early = ev.find(e => e.name === 'BrowserMainLoop::EarlyInitialization'); const fcp = ev.find(e => e.name === 'firstContentfulPaint');
  const nav = fcp && ev.find(e => e.pid === fcp.pid && e.name === 'DocumentLoader::CommitNavigation');
  console.log(f.split(/[\\/]/).slice(-2).join('/'), '| EarlyInit fim', r(early.ts + early.dur), '| GPU início', r(g.ts), '| coleta info', (ci.dur / 1000).toFixed(0), 'ms | EGL', (egl.dur / 1000).toFixed(0), 'ms | GPU pronta', r(g.ts + g.dur), '| commit index', nav && r(nav.ts), '| FCP', fcp && r(fcp.ts)); }
