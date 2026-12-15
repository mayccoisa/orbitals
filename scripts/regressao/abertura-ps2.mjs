import { _electron } from 'playwright-core';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const tema = process.argv[2] || 'console';
const coverIndex = process.argv.indexOf('--capa');
const sample = coverIndex < 0 ? null : {
  title: process.argv[coverIndex+2],
  front: 'data:image/jpeg;base64,' + (await readFile(process.argv[coverIndex+1])).toString('base64')
};
assert.ok(['console','padrao'].includes(tema));
if (sample) assert.ok(sample.title && process.argv.includes('--video'), 'Use --video --capa <JPEG> <título>');
const dados = await mkdtemp(path.join(tmpdir(), 'orbitals-ps2-'));
console.log(dados);
assert.ok((await readFile('main.js', 'utf8')).includes('process.env.ORBITALS_DATA_DIR'));
const ui = { bootAnim: true, updateCheck: false, forkTheme: tema, startMode: tema === 'console' ? 'console' : 'desktop',
  startFullscreen: false, autoCovers: false, autoManuals: false, language: 'pt',
  lastSeenVersion: JSON.parse(await readFile('package.json', 'utf8')).version };
await writeFile(path.join(dados, 'config.json'), JSON.stringify({ setupDone: true, ui }));
const env = { ...process.env, ORBITALS_DATA_DIR: dados };
delete env.ELECTRON_RUN_AS_NODE;
const app = await _electron.launch({ args: ['.', '--windowed', '--mute-audio'], env });
try {
  const page = app.windows().find(w => w.url().includes('index.html')) ||
    await app.waitForEvent('window', w => w.url().includes('index.html'));
  page.on('console', msg => { if (/boot-anim|cena 3D|WebGL.*error/i.test(msg.text())) console.log(msg.text().slice(0,200)); });
  await page.waitForFunction(() => window.FORK_BOOT_ANIM?.enabled(), null, { timeout: 18000 });
  assert.equal(await page.evaluate(() => FORK_HUB.getTheme()), tema);
  await page.setViewportSize(sample ? {width:1920,height:1080} : tema === 'console' ? {width:1366,height:768} : {width:1280,height:720});
  await page.waitForTimeout(3000);
  const dismissUpdate = () => page.evaluate(() => document.querySelector('[data-upd="later"]')?.click());
  await dismissUpdate();
  const video = process.argv.includes('--video');
  if (video) {
    const now = Date.now();
    await page.clock.install({ time: now });
    await page.clock.pauseAt(now+2000);
  }
  await page.evaluate(async ({video, sample}) => {
    function demoCover() {
      const c = document.createElement('canvas');
      c.width = 420; c.height = 600;
      const ctx = c.getContext('2d');
      const sky = ctx.createLinearGradient(0,0,170,600);
      ['#121734','#406ec6','#ff9466','#121734'].forEach((v,i) => sky.addColorStop(i/3,v));
      ctx.fillStyle = sky; ctx.fillRect(0,0,420,600);
      ctx.fillStyle = '#fff3ba'; ctx.beginPath(); ctx.arc(242,306,112,0,7); ctx.fill();
      for (let i=0;i<5;i++) {
        ctx.fillStyle = ['#ac5351','#783a59','#482c59','#231f45','#0d102b'][i];
        ctx.beginPath(); ctx.moveTo(0,600);
        for(let x=0;x<=420;x++) ctx.lineTo(x,335+i*49+Math.sin(x/60+i*4)*39+Math.cos(x/17)*5);
        ctx.lineTo(420,600); ctx.fill();
      }
      ctx.fillStyle = 'white'; ctx.font = '600 53px sans-serif'; ctx.textAlign='center';
      ctx.fillText('SOLSTÍCIO',210,165);
      ctx.fillStyle='#070812'; ctx.fillRect(0,0,420,55);
      ctx.fillStyle='white'; ctx.font='500 28px sans-serif'; ctx.textAlign='left';
      ctx.fillText('PlayStation 2',18,37);
      ctx.font='500 13px sans-serif'; ctx.fillText('ORBITALS',18,574);
      return c.toDataURL();
    }
    document.getElementById('forkHub')?.classList.remove('open');
    if (sample) {
      const image = new Image();
      image.src = sample.front;
      await image.decode();
    }
    const game = {id:'teste',title:sample?.title || 'Solstício',art:{front:sample?.front || demoCover()}};
    const shelf = {id:'ps2',name:'PlayStation 2',emulatorName:'PCSX2'};
    if (FORK_HUB.getTheme() === 'console') {
      document.getElementById('app').classList.add('launching');
      FORK_CONSOLE_LAUNCH.begin(game,shelf,sample ? {} : {getGameStats:()=>({teste:{totalSec:9200}})});
    } else FORK_BOOT_ANIM.play(game,shelf);
    if (!video) FORK_BOOT_ANIM._step(1);
  },{video,sample});
  if (video) {
    const statuses = [];
    for (let i=0;i<84;i++) {
      await page.clock.fastForward(40);
      await dismissUpdate();
      await page.screenshot({path:path.join(dados,'frame'+i+'.png')});
      if (tema === 'console' && [6,20,50].includes(i)) {
        statuses.push(await page.locator('[data-fkcl-status]').innerText());
        console.log(i,statuses.at(-1));
      }
    }
    await page.clock.resume();
    if (tema === 'console') assert.deepEqual(statuses,['Preparando o jogo...', 'Abrindo PCSX2...', 'Iniciando jogo...']);
  }
  if (sample && video) {
    assert.equal(await page.locator('.fkba.is-3d .fkba-canvas').isVisible(),true);
    assert.equal(await page.locator(tema === 'console' ? '.fkcl-title' : '.fkba-title').innerText(),sample.title);
    console.log('Prévia concluída com a capa local, sem iniciar o emulador.');
  } else {
    for (const step of [1,2,3,4,5]) {
      await page.evaluate(n => FORK_BOOT_ANIM._step(n),step);
      await page.waitForTimeout(850);
      await dismissUpdate();
      const effect = await page.evaluate(() => {
        const el = document.querySelector('.fkba-canvas');
        const rect = el.getBoundingClientRect();
        return [getComputedStyle(el).display,Math.round(rect.width),Math.round(rect.height),el.width,el.height];
      });
      console.log(step,effect);
      assert.equal(effect[0],'block');
      assert.equal(effect[1],page.viewportSize().width);
      assert.ok(Math.abs(effect[2]-page.viewportSize().height*0.87)<1);
      assert.ok(effect[3] >= effect[1] && effect[4] >= effect[2]);
      await page.screenshot({path:path.join(dados,step+'.png')});
    }
    const footer = await page.evaluate(() => {
      const consoleMode = FORK_HUB.getTheme() === 'console';
      const bar = document.querySelector(consoleMode ? '.fkcl-bar' : '.fkba-bar');
      const r = bar.getBoundingClientRect();
      return [r.top/innerHeight,r.bottom/innerHeight,bar.getAttribute('aria-valuenow'),bar.firstElementChild.getBoundingClientRect().width/r.width];
    });
    console.log('barra',footer);
    assert.ok(footer[0]>0.73 && footer[1]<1);
    if (tema === 'console') {
      assert.equal(footer[2],'86');
      assert.equal(await page.locator('.fkcl-step-icon svg').count(),3);
      const win = await app.browserWindow(page);
      await win.evaluate(w => w.webContents.send('run:ready'));
      await page.waitForFunction(() => document.querySelector('[data-fkcl-status]').textContent === 'Jogo em execução');
      assert.equal(await page.locator('.fkcl-bar').getAttribute('aria-valuenow'),'100');
      console.log('run:ready simulado, jogo em execução, 100%');
    }
    else assert.ok(Math.abs(footer[3]-0.88)<0.01);
    await page.setViewportSize({width:1920,height:1080});
    await page.evaluate(() => {
      FORK_BOOT_ANIM.stop();
      if (FORK_HUB.getTheme() === 'console') FORK_CONSOLE_LAUNCH.begin({title:'Sem capa'},{id:'ps2'});
      else FORK_BOOT_ANIM.play({title:'Sem capa'},{id:'ps2'});
      FORK_BOOT_ANIM._step(4);
    });
    await page.waitForTimeout(750);
    assert.equal(await page.locator('.is-3d .fkba-canvas').isVisible(),true);
    await page.screenshot({path:path.join(dados,'sem-capa.png')});
    await page.evaluate(() => FORK_BOOT_ANIM.cut());
    await page.waitForFunction(() => !FORK_BOOT_ANIM.isActive() && !document.querySelector('.fkba.is-3d'));
    assert.equal(await page.locator('.fkba-root').isVisible(),false);
    assert.equal(await page.evaluate(() => FORK_BOOT_ANIM.play({}, {id:'wii'})),false);
    assert.equal(await page.evaluate(() => {
      document.body.classList.add('reduce-motion');
      FORK_BOOT_ANIM.play({}, {id:'ps2'});
      return document.querySelector('.fkba.is-reduced[data-step="5"] .fkba-canvas').getBoundingClientRect().width;
    }),0);
    console.log(tema,'OK: reabertura, sem capa, corte, outra plataforma e movimento reduzido');
  }
} finally { await app.close(); }
