// [FORK] Captura as quatro abas do perfil no ambiente fictício já semeado.
import fs from 'node:fs/promises';
import { send, evaluate, close } from './console-cdp.mjs';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const dir = 'dev-data/revisao-perfil';
const tabs = [['overview', 'Visão geral'], ['achievements', 'Conquistas'], ['captures', 'Capturas'], ['saves', 'Saves']];
await fs.mkdir(dir, { recursive: true });
try {
  await send('Page.reload', { ignoreCache: true });
  for (let n = 0; n < 100; n++) {
    if (await evaluate('!!window.FORK_CONSOLE?.isMounted()')) break;
    await wait(250);
  }
  await evaluate(`document.querySelector('.fkh-tile').click()`);
  for (const width of [1522, 1920]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: width === 1522 ? 856 : 1080, deviceScaleFactor: 1, mobile: false });
    for (const [id] of tabs) {
      await evaluate(`document.querySelector('[data-gtab="${id}"]').click();document.querySelector('.fkg-scroll').scrollTop=0`);
      await wait(800);
      await evaluate(`document.querySelector('.fkg-scroll').scrollTop=0`);
      await wait(100);
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      await fs.writeFile(`${dir}/${id}-${width}.png`, Buffer.from(shot.data, 'base64'));
    }
  }
  await evaluate(`document.querySelector('[data-gtab="overview"]').click();document.querySelector('.fkg-scroll').scrollTop=0`);
} finally { await send('Emulation.clearDeviceMetricsOverride'); close(); }
await fs.writeFile(`${dir}/index.html`, `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Perfil do jogo · revisão</title><style>
body{margin:0;background:#0d0e11;color:#f3efe8;font:16px "Segoe UI",system-ui,sans-serif}header{padding:24px 32px;position:sticky;top:0;background:#17191e}h1{font-size:24px;font-weight:600;margin:0 0 8px}p{color:#b9b4ab;margin:0 0 16px}nav{display:flex;flex-wrap:wrap;gap:8px}button,select{font:inherit;border:0;border-radius:20px;padding:10px 20px;background:#23262d;color:inherit;cursor:pointer}button[aria-pressed=true]{background:#f3efe8;color:#17191e}button:focus-visible,select:focus-visible{outline:2px solid white;outline-offset:3px}main{padding:24px}img{display:block;width:100%;height:auto;border-radius:12px}a{color:inherit}
</style><header><h1>Perfil do jogo</h1><p>Composição XFSE Compact e Helium. Biblioteca, conquistas, capturas, saves e vídeo com dados fictícios.</p><nav aria-label="Abas do perfil">${tabs.map(([id, label]) => `<button data-tab="${id}" aria-pressed="${id === 'overview'}">${label}</button>`).join('')}<select aria-label="Largura da captura"><option>1522</option><option>1920</option></select></nav></header><main><img alt="Visão geral do perfil do jogo" src="overview-1522.png"></main><script>
let tab='overview';const image=document.querySelector('img'),select=document.querySelector('select');function show(){image.src=tab+'-'+select.value+'.png';image.alt=document.querySelector('[data-tab="'+tab+'"]').textContent+' do perfil do jogo'}document.querySelectorAll('[data-tab]').forEach(button=>button.onclick=()=>{tab=button.dataset.tab;document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));show()});select.onchange=show;
</script></html>`);
console.log(`${dir}/index.html`);
