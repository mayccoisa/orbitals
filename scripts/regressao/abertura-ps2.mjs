import { _electron } from 'playwright-core';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const tema = process.argv[2] || 'console';
const id = process.argv.find(x=>x.startsWith('--plataforma='))?.split('=')[1] || 'ps2';
const shelf = {
  megadrive:{id,name:'Mega Drive',emulatorName:'RetroArch'},
  snes:{id,name:'Super Nintendo',emulatorName:'Snes9x'},
  n64:{id,name:'Nintendo 64',emulatorName:'Mupen64Plus'},
  x360:{id,name:'Xbox 360',emulatorName:'Xenia'},
  ps3:{id,name:'PlayStation 3',emulatorName:'RPCS3'},
  ps4:{id,name:'PlayStation 4',emulatorName:'shadPS4'},
  mastersystem:{id,name:'Master System',emulatorName:'RetroArch'},
  xbox:{id,name:'Xbox',emulatorName:'xemu'},
  psx:{id,name:'PlayStation',emulatorName:'DuckStation'},
  gba:{id,name:'Game Boy Advance',emulatorName:'mGBA'},
  ps2:{id,name:'PlayStation 2',emulatorName:'PCSX2'},
  psp:{id,name:'PSP',emulatorName:'PPSSPP'},
  sw:{id,name:'Nintendo Switch',emulatorName:'Ryujinx'}
}[id];
assert.ok(shelf);
const coverIndex = process.argv.indexOf('--capa');
const sample = coverIndex < 0 ? null : {
  title: process.argv[coverIndex+2],
  front: 'data:image/jpeg;base64,' + (await readFile(process.argv[coverIndex+1])).toString('base64')
};
assert.ok(['console','padrao'].includes(tema));
if (sample) assert.ok(sample.title && process.argv.includes('--video'), 'Use --video --capa <JPEG> <título>');
const dados = await mkdtemp(path.join(tmpdir(), 'orbitals-'+id+'-'));
console.log(dados);
assert.ok((await readFile('main.js', 'utf8')).includes('process.env.ORBITALS_DATA_DIR'));
const ui = { bootAnim: true, luckyThemeEnabled: false, updateCheck: false, forkTheme: tema, startMode: tema === 'console' ? 'console' : 'desktop',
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
  await page.waitForFunction(() => window.FORK_BOOT_ANIM?.enabled(), null, { timeout: 45000 });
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
  // Apenas para inspeção do relevo. A câmera normal continua sendo testada nas cinco poses.
  const detail = process.argv.includes('--detalhe') && ['megadrive','snes','n64','x360','sw','psp','ps3','ps4','mastersystem','xbox'].includes(id);
  if (detail) await page.evaluate(() => {
    const original = FORK_BOOT_PORTABLE.build;
    FORK_BOOT_PORTABLE.build = (scene,camera,...args) => {
      const draw = original(scene,camera,...args);
      window.inspecionarBotoes = false;
      return (step,t) => {
        draw(step,t);
        if (!window.inspecionarBotoes) return;
        const view = {
          megadrive:[[-.35,.486,.32],[.419,1.97,1.67]],
          snes:[[0,.495,.417],[.47,1.52,1.9]],
          n64:[[0,.299,.828],[.419,.93,2.53]],
          x360:[[.141,.347,1.22],[.67,.943,3.13]],
          ps3:[[.586,.47,1.3],[1.12,.682,2.59]],
          ps4:[[-.083,.268,1.402],[1.25,.666,2.517]],
          mastersystem:[[.659,.323,.119],[.614,1.829,1.288]],
          xbox:[[.013,.278,1.242],[1.08,.652,2.69]]
        }[args[0].skin];
        if (view) {
          const unit=scene.getObjectByName('leitor').parent;
          const point=coords=>unit.localToWorld(new BS3D.THREE.Vector3(...coords));
          camera.position.copy(point(view[1]));
          camera.lookAt(point(view[0]));
          return;
        }
        const key = scene.getObjectsByProperty('name','botao').find(obj =>
          obj.parent.getWorldPosition(new BS3D.THREE.Vector3()).x>0);
        const focus = key.parent.localToWorld(new BS3D.THREE.Vector3(
          key.position.x,key.position.y-(args[0].skin==='psp' ? .092:.093),key.position.z));
        const offset = new BS3D.THREE.Vector3(.58,.38,.54)
          .applyQuaternion(key.parent.getWorldQuaternion(new BS3D.THREE.Quaternion()));
        camera.position.copy(focus).add(offset);
        camera.lookAt(focus);
      };
    };
  });
  await page.evaluate(async ({video, sample, shelf}) => {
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
      if (['snes','n64'].includes(shelf.id)) {
        const wide=document.createElement('canvas');
        wide.width=840;wide.height=600;
        const art=wide.getContext('2d');
        art.drawImage(c,0,55,420,545,0,52,840,548);
        art.fillStyle='#0d1020';art.fillRect(0,0,840,52);
        art.fillStyle='white';art.font='bold 31px Arial';art.fillText(shelf.name,28,36);
        art.font='bold 79px Arial';art.textAlign='center';art.fillText('SOLSTÍCIO',420,195);
        return wide.toDataURL();
      }
      ctx.fillStyle = 'white'; ctx.font = '600 53px sans-serif'; ctx.textAlign='center';
      ctx.fillText('SOLSTÍCIO',210,165);
      ctx.fillStyle='#070812'; ctx.fillRect(0,0,420,55);
      ctx.fillStyle='white'; ctx.font='500 28px sans-serif'; ctx.textAlign='left';
      ctx.fillText(shelf.name,18,37);
      ctx.font='500 13px sans-serif'; ctx.fillText('ORBITALS',18,574);
      if (['psx','gba'].includes(shelf.id)) {
        const square=document.createElement('canvas');
        square.width=420;
        square.height=shelf.id==='gba'?505:420;
        const art=square.getContext('2d');
        art.drawImage(c,0,55,420,545,0,0,420,square.height);
        art.fillStyle='#090916';art.fillRect(0,0,420,38);
        art.fillStyle='white';art.font='500 22px Arial';
        art.fillText(shelf.name,14,27);
        return square.toDataURL();
      }
      return c.toDataURL();
    }
    document.getElementById('forkHub')?.classList.remove('open');
    if (sample) {
      const image = new Image();
      image.src = sample.front;
      await image.decode();
    }
    const game = {id:'teste',title:sample?.title || 'Solstício',art:{front:sample?.front || demoCover()}};
    if (FORK_HUB.getTheme() === 'console') {
      document.getElementById('app').classList.add('launching');
      FORK_CONSOLE_LAUNCH.begin(game,shelf,sample ? {} : {getGameStats:()=>({teste:{totalSec:9200}})});
    } else FORK_BOOT_ANIM.play(game,shelf);
    if (!video) FORK_BOOT_ANIM._step(1);
  },{video,sample,shelf});
  const mechanism = {
    megadrive:['slot','cart'], snes:['slot','cart'], n64:['slot','cart'], x360:['tray','disc'],
    ps3:['slot','disc'], ps4:['slot','disc'], mastersystem:['slot','cart'], xbox:['tray','disc'], psx:['top','disc'], gba:['slot','cart'], ps2:['tray','disc'], psp:['hatch','umd'], sw:['slot','cart'] };
  assert.deepEqual(await page.locator('.fkba').evaluate(el =>
    [el.dataset.skin,el.dataset.drive,el.dataset.media]),[id,...mechanism[id]]);
  if (video) {
    const statuses = [];
    const frames = id==='psx' ? 114 : ['psp','gba'].includes(id) ? 92 : 84;
    for (let i=0;i<frames;i++) {
      await page.clock.fastForward(40);
      await dismissUpdate();
      await page.screenshot({path:path.join(dados,'frame'+i+'.png')});
      if (tema === 'console' && [6,20,50].includes(i)) {
        statuses.push(await page.locator('[data-fkcl-status]').innerText());
        console.log(i,statuses.at(-1));
      }
    }
    await page.clock.resume();
    if (tema === 'console') assert.deepEqual(statuses,['Preparando o jogo...', 'Abrindo '+shelf.emulatorName+'...', 'Iniciando jogo...']);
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
      if (step===1 && detail) {
        await page.evaluate(() => {
          window.inspecionarBotoes=true;
          FORK_BOOT_ANIM._step(1);
        });
        await page.waitForTimeout(850);
        await page.screenshot({path:path.join(dados,'botoes.png'),
          clip:{x:0,y:0,width:page.viewportSize().width,height:Math.floor(page.viewportSize().height*.76)}});
        await page.evaluate(() => { window.inspecionarBotoes=false; });
      }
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
    await page.evaluate(id => {
      FORK_BOOT_ANIM.stop();
      if (FORK_HUB.getTheme() === 'console') FORK_CONSOLE_LAUNCH.begin({title:'Sem capa'},{id});
      else FORK_BOOT_ANIM.play({title:'Sem capa'},{id});
      FORK_BOOT_ANIM._step(4);
    },id);
    await page.waitForTimeout(750);
    assert.equal(await page.locator('.is-3d .fkba-canvas').isVisible(),true);
    await page.screenshot({path:path.join(dados,'sem-capa.png')});
    await page.evaluate(() => FORK_BOOT_ANIM.cut());
    await page.waitForFunction(() => !FORK_BOOT_ANIM.isActive() && !document.querySelector('.fkba.is-3d'));
    assert.equal(await page.locator('.fkba-root').isVisible(),false);
    for (const unknown of ['wii','sw2','xboxpc','ps5']) {
      assert.equal(await page.evaluate(id => FORK_BOOT_ANIM.play({}, {id}),unknown),false);
    }
    assert.equal(await page.evaluate(id => {
      document.body.classList.add('reduce-motion');
      FORK_BOOT_ANIM.play({}, {id});
      return document.querySelector('.fkba.is-reduced[data-step="5"] .fkba-canvas').getBoundingClientRect().width;
    },id),0);
    if (id!=='ps2') {
      assert.equal(await page.locator('.fkba-console').isVisible(),false);
      assert.equal(await page.locator('.fkba-media').isVisible(),false);
      assert.equal(await page.locator('.fkba-case').isVisible(),true);
    }
    console.log(tema,'OK: reabertura, sem capa, corte, outra plataforma e movimento reduzido');
  }
} finally { await app.close(); }
