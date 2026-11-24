// [FORK] Bench local das fontes. Recursos extras ficam somente em dev-data, fora do tema.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { send, evaluate, close } from './console-cdp.mjs';
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(repo, 'dev-data', 'bench-fontes');
await fs.mkdir(out, { recursive: true });
const fonts = [
  { id: 'segoe', name: 'Segoe UI Variable', family: '"Segoe UI Variable", "Segoe UI", system-ui, sans-serif' },
  ...[['inter', 'Inter'], ['figtree', 'Figtree'], ['manrope', 'Manrope'], ['plus-jakarta-sans', 'Plus Jakarta Sans']].map(([id, name]) => ({ id, name, family: `"Bench ${name}", sans-serif`, remote: `https://cdn.jsdelivr.net/npm/@fontsource-variable/${id}/files/${id}-latin-wght-normal.woff2` })),
  { id: 'lexend', name: 'Lexend', family: '"Bench Lexend", sans-serif', files: [400, 500, 600].map(weight => ({ path: `renderer/fonts/lexend-latin-${weight}-normal.woff2`, weight })) },
  { id: 'mona', name: 'Mona Sans', family: '"Bench Mona Sans", sans-serif', files: [{ path: 'renderer/fonts/mona-sans-latin.woff2', weight: '400 600' }] }
];
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const screens = process.argv.includes('--so-inicio') ? ['inicio'] : ['inicio', 'jogo', 'conquistas'];
const report = [];
try {
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  await send('Page.reload', { ignoreCache: true });
  await wait(3500);
  for (const font of fonts) {
    const files = font.files || [];
    if (font.remote) {
      const file = path.join(out, `${font.id}.woff2`);
      try { await fs.access(file); } catch {
        const response = await fetch(font.remote, { signal: AbortSignal.timeout(30000) });
        if (!response.ok) throw new Error(`Fonte ${font.name}: HTTP ${response.status}`);
        const data = Buffer.from(await response.arrayBuffer());
        if (data.length > 2000000) throw new Error('Arquivo de fonte excede o limite do bench.');
        await fs.writeFile(file, data);
      }
      files.push({ path: file, weight: '400 600' });
    }
    for (const file of files) {
      const bytes = (await fs.readFile(path.resolve(repo, file.path))).toString('base64');
      await evaluate(`(async()=>{const face=new FontFace(${JSON.stringify(`Bench ${font.name}`)},Uint8Array.from(atob(${JSON.stringify(bytes)}),c=>c.charCodeAt(0)),{weight:${JSON.stringify(String(file.weight))}});await face.load();document.fonts.add(face)})()`);
    }
    for (const width of [1522, 1920]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: width === 1920 ? 1080 : 856, deviceScaleFactor: 1, mobile: false });
      await evaluate(`document.querySelector('#forkHub').style.setProperty('--fkc-font',${JSON.stringify(font.family)})`);
      for (const screen of screens) {
        if (screen === 'inicio') {
          await evaluate(`(()=>{if(FORK_CONSOLE_GAME.isOpen())FORK_CONSOLE_GAME.close();if(FORK_CONSOLE.getSection()!=='home')document.querySelector('[data-sec="home"]').click();document.querySelector('.fkh-scroll').scrollTop=0;document.querySelector('.fkc-sec').focus()})()`);
        } else if (screen === 'jogo') {
          await evaluate(`document.querySelector('.fkh-tile').click()`);
        } else {
          await evaluate(`FORK_CONSOLE_GAME.close();FORK_CONSOLE.openProfile('achievements')`);
        }
        await wait(1100);
        await evaluate(`(async()=>{await document.fonts.ready;const clock=document.querySelector('.fkc-clock');if(clock)clock.textContent='20:50';await Promise.all([...document.querySelectorAll('.fkc img')].filter(i=>i.loading!=='lazy').map(i=>i.decode().catch(()=>null)))})()`);
        const metrics = await evaluate(`(()=>{const root=document.querySelector('.fkc');return {font:getComputedStyle(root).fontFamily,body:getComputedStyle(root).fontSize,images:[...root.querySelectorAll('img')].filter(i=>i.getBoundingClientRect().top<innerHeight&&i.getBoundingClientRect().bottom>0&&!i.complete).length,cards:document.querySelector('.fkh-cards')?.innerText,text:root.innerText.slice(0,400)}})()`);
        const file = `${font.id}-${width}-${screen}.png`;
        const shot = await send('Page.captureScreenshot', { format: 'png' });
        await fs.writeFile(path.join(out, file), Buffer.from(shot.data, 'base64'));
        report.push({ font: font.name, width, screen, file, ...metrics });
        console.log(`${font.name} · ${width} · ${screen}`);
      }
    }
  }
  const html = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Orbitals · comparação de fontes</title><style>
  *{box-sizing:border-box}body{margin:0;background:#0d0e11;color:#f3efe8;font:15px "Segoe UI",system-ui,sans-serif}header{padding:28px 32px;position:sticky;top:0;background:#17191ef5;z-index:2}h1{font-size:24px;font-weight:600;margin:0 0 8px}p{color:#b9b4ab;margin:8px 0}label{display:inline-flex;gap:8px;align-items:center;margin:12px 24px 0 0}select,button{font:inherit;padding:8px 12px;border:1px solid #ffffff30;border-radius:8px;background:#23262d;color:inherit}main{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px;padding:28px 32px}figure{margin:0;min-width:0}figcaption{font-size:18px;font-weight:500;margin-bottom:10px}img{display:block;width:100%;border-radius:8px;border:1px solid #ffffff20}a{color:inherit}footer{padding:0 32px 28px;color:#b9b4ab}@media(max-width:1000px){main{grid-template-columns:1fr}}
  </style><header><h1>Console · escolha da fonte</h1><p>Mesmos dados fictícios, escala de 1,25 e pesos 400, 500 e 600. Clique na imagem para conferir em tamanho real.</p><label>Tela <select id="tela"><option value="inicio">Início</option><option value="jogo">Perfil do jogo</option><option value="conquistas">Conquistas</option></select></label><label>Largura <select id="largura"><option>1522</option><option>1920</option></select></label><label>Comparar <select id="filtro"><option value="todas">Todas as fontes</option>${fonts.map(f => `<option value="${f.id}">${f.name}</option>`).join('')}</select></label></header><main>${fonts.map(f => `<figure data-font="${f.id}"><figcaption>${f.name}</figcaption><a target="_blank"><img alt="Tema Console com ${f.name}"></a></figure>`).join('')}</main><footer>Fontes adicionais carregadas somente para o bench. O tema continua com Segoe UI Variable. Lexend usa os arquivos 400, 500 e 600 do app. As fontes externas são do catálogo Fontsource.</footer><script>
  function render(){for(const figure of document.querySelectorAll('figure')){figure.hidden=filtro.value!=='todas'&&filtro.value!==figure.dataset.font;const file=figure.dataset.font+'-'+largura.value+'-'+tela.value+'.png';figure.querySelector('img').src=file;figure.querySelector('a').href=file}}for(const s of document.querySelectorAll('select'))s.onchange=render;render();</script></html>`;
  await fs.writeFile(path.join(out, 'index.html'), html);
  const reportFile = path.join(out, 'verificacao.json');
  let previous = [];
  if (screens.length === 1) {
    try { previous = JSON.parse(await fs.readFile(reportFile, 'utf8')).filter(item => item.screen !== 'inicio'); }
    catch (error) { if (error.code !== 'ENOENT') console.warn('Não foi possível reaproveitar o relatório anterior:', error.message); }
  }
  await fs.writeFile(reportFile, JSON.stringify([...previous, ...report], null, 2));
} finally {
  await evaluate(`document.querySelector('#forkHub').style.removeProperty('--fkc-font')`).catch(error => console.warn(error.message));
  await send('Emulation.clearDeviceMetricsOverride').catch(error => console.warn(error.message));
  close();
}
