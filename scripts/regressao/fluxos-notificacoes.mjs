// Notificações nos dois modos. O aviso de conquista é uma janela própria do processo principal, a mesma nos dois.
// O que o caso prova: com o jogo aberto (onGameStart real) e "Silenciar em jogo" no padrão, a primeira conquista
// passa pelo onEvent real do gerenciador e abre a janela do aviso (toast.html), sem cair em "suprimidos".
// O que ele NÃO prova: a detecção na Steam (UserGameStats/Web API); o desbloqueio entra a partir do onEvent.

const TOCA = ['main/fork/notifications', 'main/fork/achievement-toast', 'main/fork/achievements', 'main/fork/steam-achievement-watch', 'main/fork/index', 'renderer/fork/achievements/toast'];

async function primeiraConquista(page, h) {
  const { app, sleep } = h;
  const r = await app.evaluate(async () => {
    if (!global.__e2eAch || !global.__e2eCache) return { erro: 'gancho-main.cjs não carregou' };
    const idx = Object.values(global.__e2eCache).find(m => /main[\\/]fork[\\/]index\.js$/.test(m.id));
    if (!idx) return { erro: 'main/fork/index.js fora do cache' };
    idx.exports.onGameStart('e2e-primeira-conquista');
    const settings = await Promise.resolve(global.__e2eAch.inst.getSettings());
    global.__e2eAch.onEvent({
      type: 'unlock',
      game: { id: 'e2e-primeira-conquista', title: 'E2E Alfa', total: 12, provider: 'Steam' },
      achievement: { id: 'FIRST', name: 'Primeiro passo', description: 'Desbloqueie a primeira conquista do perfil.', rarity: 72.4, icon: '' },
      settings
    });
    return { ok: true };
  });
  if (r.erro) return r.erro;
  let toast = null; const t0 = Date.now();
  while (Date.now() - t0 < 6000) { toast = app.windows().find(w => /toast\.html/.test(w.url())); if (toast) break; await sleep(150); }
  const d = await page.evaluate(`boxshelf.fork.notificationsList({}).then(d => ({ suprimidos: d.suppressedCount, dndInGame: d.dndInGame, inGame: d.inGame }))`);
  await app.evaluate(() => { const idx = Object.values(global.__e2eCache).find(m => /main[\\/]fork[\\/]index\.js$/.test(m.id)); if (idx.exports.onGameUndo) idx.exports.onGameUndo(); }).catch(() => {});
  if (!toast) return `o aviso da conquista não abriu (suprimidos ${d.suprimidos}, dndInGame ${d.dndInGame}, inGame ${d.inGame})`;
  return d.suprimidos ? `o aviso abriu mas a central contou ${d.suprimidos} suprimido(s)` : null;
}

// Leva de três com 3 avisos ao mesmo tempo: os três abrem juntos, a platina fica por último, só um toca som e cada
// cartão sai com animação antes de a janela fechar.
async function levaDeConquistas(page, h) {
  const { app, sleep } = h;
  for (let i = 0; i < 120 && app.windows().some(w => /toast\.html/.test(w.url())); i++) await sleep(100); // o aviso do caso anterior ocuparia uma das três vagas
  const r = await app.evaluate(async () => {
    const ach = global.__e2eAch;
    if (!ach) return { erro: 'gancho-main.cjs não carregou' };
    const settings = { ...(await ach.inst.getSettings()), toastMaxVisible: 3, toastSeconds: 4, toastVolume: 0, screenshotOnAchievement: false };
    const game = { libraryId: 'e2e-leva', title: 'E2E Alfa', total: 3, provider: 'Steam' };
    // imagem local pelo mesmo caminho do app: pasta achievement-art servida por bsfile:
    const req = process.getBuiltinModule('module').createRequire(Object.values(global.__e2eCache).find(m => /main[\\/]fork[\\/]index\.js$/.test(m.id)).id);
    const fsp = req('fs/promises'), path = req('path');
    const arte = path.join(ach.inst.artDir, 'steam-440-e8c90b021cb85cc9ffa64b28bbd7b3849b0b7e22.jpg');
    await fsp.mkdir(ach.inst.artDir, { recursive: true });
    const { nativeImage } = req('electron');
    const real = await req('./steam-achievement-watch').createIconCache({ dir: ach.inst.artDir, fetchImpl: fetch }).get('https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/440/e8c90b021cb85cc9ffa64b28bbd7b3849b0b7e22.jpg');
    if (!real) await fsp.writeFile(arte, nativeImage.createFromBitmap(Buffer.alloc(64 * 64 * 4, 200), { width: 64, height: 64 }).toJPEG(90)); // sem internet
    const icone = ach.fileUrl(arte);
    const um = (id, name, rarity) => ach.onEvent({ type: 'unlock', game, settings, achievement: { id, name, description: 'Descrição da conquista de teste.', rarity, icon: icone } });
    um('A', 'Primeiro passo', 72.4);
    ach.onEvent({ type: 'complete', game, settings });
    um('B', 'Ás dos céus', 4.2);
    return { ok: true };
  });
  if (r.erro) return r.erro;
  const avisos = () => app.windows().filter(w => /toast\.html/.test(w.url()));
  const t0 = Date.now();
  while (Date.now() - t0 < 6000 && avisos().length < 3) await sleep(50);
  const abertos = avisos();
  if (abertos.length !== 3) return `abriram ${abertos.length} avisos, esperados 3`;
  const dados = abertos.map(w => ({ w, d: JSON.parse(decodeURIComponent(new URL(w.url()).hash.slice(1))) }));
  const comSom = dados.filter(x => !x.d.mute);
  if (comSom.length !== 1 || !comSom[0].d.complete) return `som em ${comSom.length} aviso(s), esperado só na platina`;
  const alvo = dados.find(x => x.d.name === 'Ás dos céus');
  if (!alvo || alvo.d.trophy !== 'gold') return 'a conquista de 4,2% não veio como ouro';
  const img = await alvo.w.evaluate(async () => { const i = document.getElementById('icon'); for (let n = 0; n < 40 && !(i.naturalWidth && getComputedStyle(i).display !== 'none'); n++) await new Promise(r => setTimeout(r, 25)); return { src: i.src, w: i.naturalWidth, vis: getComputedStyle(i).display }; });
  if (!/^bsfile:/.test(img.src) || !img.w || img.vis === 'none') return `a imagem da conquista não apareceu no aviso (${JSON.stringify(img)})`;
  if (process.env.ORBITALS_PRINT_AVISO) await alvo.w.screenshot({ path: process.env.ORBITALS_PRINT_AVISO, omitBackground: false }).catch(() => {});
  let cheio = false, saindo = false;
  while (Date.now() - t0 < 9000) {
    const op = await alvo.w.evaluate(() => Number(getComputedStyle(document.getElementById('toast')).opacity)).catch(() => null);
    if (op === null) break;
    if (op === 1) cheio = true; else if (cheio && op < 1) saindo = true;
    await sleep(15);
  }
  if (!cheio) return 'o aviso não chegou a ficar opaco';
  if (!saindo) return 'o aviso fechou sem a animação de saída';
  const t1 = Date.now();
  while (avisos().length && Date.now() - t1 < 4000) await sleep(100);
  return avisos().length ? 'sobrou janela de aviso aberta' : null;
}

// Print feito por outro programa (M2 do Ally, Barra de Jogos) com o jogo aberto: som e aviso na hora, com "Silenciar em jogo"
async function printDeFora(page, h) {
  const { app, sleep } = h;
  await page.evaluate(`(() => { window.__sons = []; window.__play = Sound.play; Sound.play = (n, o) => { __sons.push(n); return __play(n, o); }; })()`);
  // a semente já usa esta pasta como origem e destino das capturas
  const pasta = await app.evaluate(() => process.getBuiltinModule('path').join(process.env.ORBITALS_DATA_DIR, 'semente-capturas'));
  try {
    const r = await app.evaluate(async ({ nativeImage }, dir) => {
      const fsp = process.getBuiltinModule('fs/promises'), path = process.getBuiltinModule('path');
      await fsp.mkdir(dir, { recursive: true });
      Object.values(global.__e2eCache).find(m => /main[\\/]fork[\\/]index\.js$/.test(m.id)).exports.onGameStart('e2e-print');
      await new Promise(ok => setTimeout(ok, 300));
      const px = Buffer.alloc(320 * 180 * 4); for (let i = 0; i < px.length; i += 4) { px[i] = 150; px[i + 1] = 90; px[i + 2] = 60; px[i + 3] = 255; }
      const f = path.join(dir, `e2e-print-${Date.now()}.png`);
      await fsp.writeFile(f, nativeImage.createFromBitmap(px, { width: 320, height: 180 }).toPNG());
      global.__e2ePrint = f; return true;
    }, pasta);
    if (!r) return 'não deu para simular o print';
    let toast = null; const t0 = Date.now();
    while (Date.now() - t0 < 6000 && !toast) { toast = app.windows().find(w => /toast\.html/.test(w.url())); if (!toast) await sleep(80); }
    if (!toast) return 'o print de outro programa não abriu aviso com o jogo aberto';
    const demora = Date.now() - t0;
    await sleep(500);
    const txt = await toast.evaluate(() => document.body.innerText).catch(() => '');
    if (!/Captura salva/i.test(txt)) return `o aviso não diz Captura salva: ${txt.slice(0, 80)}`;
    if (process.env.ORBITALS_PRINT_AVISO) await toast.screenshot({ path: process.env.ORBITALS_PRINT_AVISO }).catch(() => {});
    const sons = await page.evaluate(`__sons.filter(n => n === 'shot').length`);
    if (sons !== 1) return `o som do print tocou ${sons} vez(es), esperado 1`;
    return demora > 3000 ? `o aviso demorou ${demora} ms` : null;
  } finally {
    await page.evaluate(`(() => { Sound.play = window.__play; })()`);
    await app.evaluate(async () => {
      const i = Object.values(global.__e2eCache).find(m => /main[\\/]fork[\\/]index\.js$/.test(m.id)); if (i.exports.onGameUndo) i.exports.onGameUndo();
      if (global.__e2ePrint) await process.getBuiltinModule('fs/promises').rm(global.__e2ePrint, { force: true });
    });
  }
}

// A barra de volume de verdade, na tela: o nível certo, sem pegar o foco da janela do jogo, e some sozinha
async function barraDeVolume(page, h) {
  const { app, sleep } = h;
  const foco = () => app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getFocusedWindow(); return w ? w.id : 0; });
  const antes = await foco();
  await app.evaluate(async () => {
    const id = Object.values(global.__e2eCache).find(m => /main[\\/]fork[\\/]index\.js$/.test(m.id)).id;
    const req = process.getBuiltinModule('module').createRequire(id);
    global.__e2eOsd = req('./volume-osd').createVolumeOsd({ log: (...a) => { global.__e2eOsdErro = a.join(' '); } });
    await global.__e2eOsd.show({ level: 34, muted: false });
  });
  try {
    let w = null; for (let i = 0; i < 40 && !w; i++) { w = app.windows().find(x => /volume-osd\.html/.test(x.url())); if (!w) await sleep(50); }
    if (!w) return `a barra de volume não abriu (${await app.evaluate(() => global.__e2eOsdErro || '')})`;
    await sleep(350);
    const ler = () => w.evaluate(() => { const o = document.getElementById('osd'), p = document.getElementById('bar'), r = o.getBoundingClientRect(); return { num: document.getElementById('num').textContent, val: p.value, larg: p.getBoundingClientRect().width, op: +getComputedStyle(o).opacity, mudo: getComputedStyle(document.querySelector('.off')).display !== 'none', cabe: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; });
    const a = await ler();
    if (a.num !== '34' || a.val !== 34 || a.larg < 150 || a.op < 0.95 || a.mudo || !a.cabe) return `barra errada: ${JSON.stringify(a)}`;
    const dirPrint = process.env.ORBITALS_PRINT_VOLUME;
    if (dirPrint) await w.screenshot({ path: dirPrint });
    if ((await foco()) !== antes) return 'a barra de volume pegou o foco';
    await app.evaluate(() => global.__e2eOsd.show({ level: 34, muted: true }));
    await sleep(200);
    if (!(await ler()).mudo) return 'no mudo o ícone não muda';
    const visivel = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some(x => /volume-osd/.test(x.webContents.getURL()) && x.isVisible()));
    if (!(await visivel())) return 'a barra não está visível';
    await sleep(2300);
    return (await visivel()) ? 'a barra não sumiu sozinha' : null;
  } finally { await app.evaluate(() => { global.__e2eOsd.dispose(); }); }
}

// Prints automáticos: com o jogo aberto, a foto sai sozinha, vira um PNG de verdade e aparece em Capturas. A imagem é a tela
// deste PC, então fica só na pasta temporária da suíte e é apagada no fim do caso, sem ninguém abrir.
async function comPrintReal(page, h, fazer) {
  const { app, sleep } = h;
  // como no uso real: a foto nasce numa pasta e vai organizada para outra, que é a da galeria
  await app.evaluate(async () => {
    const fsp = process.getBuiltinModule('fs/promises'), path = process.getBuiltinModule('path'), os = process.getBuiltinModule('os');
    const raiz = await fsp.mkdtemp(path.join(os.tmpdir(), 'orbitals-regressao-prints-')), cfg = global.__e2eCap.getConfig();
    global.__e2ePrints = { raiz, antes: { ...cfg } };
    Object.assign(cfg, { sourceFolders: path.join(raiz, 'nasce'), destinationFolder: path.join(raiz, 'galeria'), moveFiles: true, writeLog: false, autoCaptureEnabled: false });
    await fsp.mkdir(cfg.sourceFolders); await fsp.mkdir(cfg.destinationFolder);
  });
  const galeria = () => page.evaluate(`boxshelf.fork.capturesGallery({}).then(g => (g.items || []).map(i => i.path || i.file || i.full || ''))`);
  const inicio = new Set(await galeria());
  await app.evaluate(() => {
    global.__e2ePrintReal = true;
    global.__e2eTocou = []; // [quando, aviso] das janelas de aviso que apareceram
    const { BrowserWindow } = process.getBuiltinModule('module').createRequire(Object.values(global.__e2eCache).find(m => /main[\\/]fork[\\/]index\.js$/.test(m.id)).id)('electron');
    global.__e2eVigia = setInterval(() => { for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed() && !w.__visto && /toast\.html/.test(w.webContents.getURL()) && w.isVisible()) { w.__visto = true; global.__e2eTocou.push(Date.now()); } }, 10);
  });
  const novas = async () => (await galeria()).filter(f => !inicio.has(f));
  const esperar = async (n, ms) => { const t0 = Date.now(); let l = []; while (Date.now() - t0 < ms) { l = await novas(); if (l.length >= n) break; await sleep(150); } return l; };
  const foto = f => app.evaluate(async ({ nativeImage }, file) => {
    const fsp = process.getBuiltinModule('fs/promises'); const st = await fsp.stat(file); const s = nativeImage.createFromBuffer(await fsp.readFile(file)).getSize();
    return { quando: st.mtimeMs, w: s.width, h: s.height };
  }, f);
  try { return await fazer({ novas, esperar, foto }); } finally {
    await app.evaluate(() => {
      clearInterval(global.__e2eVigia); if (global.__e2eRelogio) { global.setInterval = global.__e2eRelogio; global.__e2eRelogio = null; }
      const i = Object.values(global.__e2eCache).find(m => /main[\\/]fork[\\/]index\.js$/.test(m.id)); if (i.exports.onGameUndo) i.exports.onGameUndo();
    });
    await sleep(1200); // print que ainda estivesse saindo
    // o próximo caso não pode herdar um aviso daqui: só segue com nenhum aberto por meio segundo
    for (let livre = 0, t0 = Date.now(); livre < 5 && Date.now() - t0 < 12000;) { livre = app.windows().some(w => /toast\.html/.test(w.url())) ? 0 : livre + 1; await sleep(100); }
    await app.evaluate(async () => {
      global.__e2ePrintReal = false;
      const cfg = global.__e2eCap.getConfig(), p = global.__e2ePrints, path = process.getBuiltinModule('path'), fsp = process.getBuiltinModule('fs/promises');
      Object.assign(cfg, p.antes); // volta sem salvar pela tela: a pasta da semente mora nos dados do app, que ela recusa
      await fsp.writeFile(path.join(process.env.ORBITALS_DATA_DIR, 'captures-config.json'), JSON.stringify(cfg, null, 2));
      await fsp.rm(p.raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    });
  }
}

// De tempos em tempos: o relógio do app é o de verdade, só que 1 minuto passa em 2 segundos
async function printPorTempo(page, h) {
  const { app, sleep } = h;
  return comPrintReal(page, h, async ({ novas, esperar, foto }) => {
    await app.evaluate(() => { const real = global.setInterval; global.__e2eRelogio = real; global.setInterval = (f, ms, ...a) => real(f, ms === 60000 ? 2000 : ms, ...a); });
    await page.evaluate(`boxshelf.fork.capturesSaveConfig({ autoCaptureEnabled: true, screenshotIntervalMinutes: 1 })`);
    await sleep(2600);
    if ((await novas()).length) return 'tirou print sem jogo aberto';
    await app.evaluate(() => { Object.values(global.__e2eCache).find(m => /main[\\/]fork[\\/]index\.js$/.test(m.id)).exports.onGameStart('e2e-print-tempo'); });
    const l = await esperar(2, 12000);
    if (l.length < 2) return `com o jogo aberto saíram ${l.length} print(s) em 12 s, esperados 2`;
    const f = await foto(l[0]);
    if (f.w < 640 || f.h < 360) return `o print saiu com ${f.w}x${f.h}`;
    await page.evaluate(`boxshelf.fork.capturesSaveConfig({ autoCaptureEnabled: false })`);
    await sleep(1200);
    const parado = (await novas()).length;
    await sleep(2800);
    if ((await novas()).length !== parado) return 'continuou tirando print depois de desligar com o jogo aberto';
    await page.evaluate(`boxshelf.fork.capturesSaveConfig({ autoCaptureEnabled: true })`);
    await app.evaluate(() => { Object.values(global.__e2eCache).find(m => /main[\\/]fork[\\/]index\.js$/.test(m.id)).exports.onGameUndo(); });
    await sleep(1200);
    const fim = (await novas()).length;
    await sleep(2800);
    return (await novas()).length !== fim ? 'continuou tirando print depois de fechar o jogo' : null;
  });
}

const desbloquear = (app, settings, conquistas) => app.evaluate(async (_, d) => {
  const ach = global.__e2eAch;
  const cfg = { ...(await ach.inst.getSettings()), toastEnabled: true, toastSeconds: 3, toastVolume: 0, toastVibrate: false, clipOnAchievement: false, screenshotOnAchievement: true, screenshotTrophies: 'all', ...d.settings };
  global.__e2eTocou.length = 0;
  for (const [id, rarity] of d.conquistas) ach.onEvent({ type: 'unlock', game: { id: 'e2e-print-conquista', title: 'E2E Alfa', total: 12, provider: 'Steam' }, settings: cfg, achievement: { id, name: id, description: '', rarity, icon: '' } });
}, { settings, conquistas });

async function printNaConquista(page, h) {
  const { app, sleep } = h;
  const avisosFora = async () => { const t0 = Date.now(); while (Date.now() - t0 < 9000 && app.windows().some(w => /toast\.html/.test(w.url()))) await sleep(100); await sleep(1100); };
  return comPrintReal(page, h, async ({ novas, esperar, foto }) => {
    await app.evaluate(() => { Object.values(global.__e2eCache).find(m => /main[\\/]fork[\\/]index\.js$/.test(m.id)).exports.onGameStart('e2e-print-conquista'); });
    const rodada = async (nome, settings, conquistas) => {
      const ja = new Set(await novas());
      await desbloquear(app, settings, conquistas);
      const t0 = Date.now(); while (Date.now() - t0 < 7000 && (await novas()).length === ja.size) await sleep(100);
      await avisosFora();
      const l = (await novas()).filter(f => !ja.has(f));
      return { nome, l, aviso: await app.evaluate(() => global.__e2eTocou[0] || 0), foto: l[0] ? await foto(l[0]) : null };
    };
    const com = await rodada('com o aviso', { screenshotKind: 'toast' }, [['Com aviso', 50]]);
    if (com.l.length !== 1 || !com.aviso) return `com o aviso: ${com.l.length} print(s), aviso ${com.aviso ? 'abriu' : 'não abriu'}`;
    if (com.foto.w < 640) return 'o print da conquista saiu vazio';
    if (com.foto.quando < com.aviso + 450) return 'o print com o aviso saiu antes de o aviso entrar';
    const limpo = await rodada('limpo', { screenshotKind: 'clean' }, [['Limpo', 50]]);
    if (limpo.l.length !== 1 || !limpo.aviso) return `limpo: ${limpo.l.length} print(s), aviso ${limpo.aviso ? 'abriu' : 'não abriu'}`;
    if (limpo.foto.quando > limpo.aviso) return `o print limpo ficou pronto ${Math.round(limpo.foto.quando - limpo.aviso)} ms depois de o aviso aparecer: sai com o aviso na imagem`;
    const sem = await rodada('sem aviso', { toastEnabled: false }, [['Sem aviso', 50]]);
    if (sem.l.length !== 1) return `com o aviso desligado: ${sem.l.length} print(s), esperado 1`;
    const baixo = await rodada('troféu abaixo', { screenshotTrophies: 'gold', toastEnabled: false }, [['Bronze', 80]]);
    if (baixo.l.length) return 'bronze gerou print com o mínimo em ouro';
    const desl = await rodada('desligado', { screenshotOnAchievement: false, toastEnabled: false }, [['Desligado', 1]]);
    if (desl.l.length) return 'gerou print com a opção desligada';
    await page.evaluate(`(() => { window.__fotos = 0; window.__fotosFim = boxshelf.fork.onCapturesChanged(i => { if (i && i.captured) window.__fotos++; }); })()`);
    const leva = await rodada('três juntas', { screenshotKind: 'clean', toastMaxVisible: 3 }, [['Um', 50], ['Dois', 50], ['Três', 50]]);
    const avisos = await page.evaluate('(() => { window.__fotosFim(); return window.__fotos; })()');
    if (!leva.l.length) return 'três conquistas juntas não geraram print';
    return avisos !== leva.l.length ? `três conquistas juntas: ${leva.l.length} arquivo(s), mas o app contou ${avisos} print(s)` : null;
  });
}

// O aviso do dia a dia (amigo, sessão, jogo novo) é pequeno e da largura do que tem dentro, em todos os estilos: nada
// cortado, nada fora da janela. O da conquista continua grande.
async function avisosPequenos(page, h) {
  const { app, sleep } = h;
  const longo = 'Nome de amigo comprido demais para caber numa linha só do aviso';
  const casos = {
    amigo: { type: 'friend', kind: 'jogando', friend: { steamid: '1', nome: 'Amigo Teste', jogo: { nome: 'Wallpaper Engine' } } },
    online: { type: 'friend', kind: 'online', friend: { steamid: '2', nome: longo } },
    sessao: { type: 'session-summary', game: { title: 'Jardim das Órbitas' }, durationText: '1h 20m', achievementsText: '19/20', capturesText: '3' },
    novos: { type: 'notification', title: 'Biblioteca', name: '12 jogos novos ou alterados', description: 'Toque no sino para ver quais jogos entraram na sua biblioteca desde a última vez.' },
    conquista: { type: 'unlock', game: { title: 'E2E Alfa' }, achievement: { name: 'Primeiro passo', description: 'Descrição da conquista de teste.', rarity: 72 } }
  };
  const abrir = (id, style) => app.evaluate((e, d) => {
    const req = process.getBuiltinModule('module').createRequire(Object.values(global.__e2eCache).find(m => /main[\\/]fork[\\/]index\.js$/.test(m.id)).id);
    if (global.__e2eAviso) global.__e2eAviso.dispose();
    global.__e2eAviso = req('./achievement-toast').createAchievementToast({ getWindow: () => null });
    global.__e2eAviso.push({ ...d.ev, settings: { toastEnabled: true, toastStyle: d.style, toastSeconds: 9, toastMaxVisible: 1, toastSound: false } });
  }, { ev: casos[id], style });
  const janelas = () => app.windows().filter(w => /toast\.html/.test(w.url()));
  const esperar = async n => { for (let i = 0; i < 80 && janelas().length !== n; i++) await sleep(60); await sleep(650); return janelas(); };
  const ler = w => w.evaluate(() => {
    const c = document.getElementById('toast'), r = c.getBoundingClientRect(), q = s => c.querySelector(s).getBoundingClientRect(), d = document.getElementById('description');
    const dentro = [...c.querySelectorAll('.pic, small, strong, #description, .tro > *')].filter(e => e.getClientRects().length).every(e => { const b = e.getBoundingClientRect(); return b.left >= r.left && b.right <= r.right + 0.5 && b.top >= r.top && b.bottom <= r.bottom + 0.5; });
    return { w: Math.round(r.width), h: Math.round(r.height), foto: Math.round(q('.pic').width), nome: parseFloat(getComputedStyle(c.querySelector('strong')).fontSize), texto: c.innerText, dentro, naJanela: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, cortou: d.scrollHeight > d.clientHeight + 1 };
  });
  try {
    for (const style of ['glass', 'card', 'xbox', 'compact']) for (const id of Object.keys(casos)) {
      if (style !== 'glass' && !['amigo', 'novos'].includes(id)) continue;
      await abrir(id, style);
      const [w] = await esperar(1); if (!w) return `o aviso ${id} não abriu`;
      if (process.env.ORBITALS_PRINT_AVISOS) await w.screenshot({ path: `${process.env.ORBITALS_PRINT_AVISOS}/${style}-${id}.png`, omitBackground: true });
      const m = await ler(w), diz = `${style}/${id}: ${JSON.stringify(m)}`;
      if (id === 'conquista') { if (m.w < 600) return 'o aviso de conquista encolheu junto, ' + diz; }
      else if (m.w > 400 || m.h > 112 || m.foto !== 54 || m.nome !== 16) return 'aviso grande demais, ' + diz;
      if (id === 'amigo' && m.w > 300) return 'sobrou espaço vazio no aviso, ' + diz;
      if (/[{}]/.test(m.texto) || (id === 'sessao' && !m.texto.includes('1h 20m'))) return 'o aviso não mostra os valores, ' + diz;
      if (!m.dentro || !m.naJanela || (style !== 'compact' && m.cortou)) return 'conteúdo cortado ou fora do aviso, ' + diz;
      await app.evaluate(() => global.__e2eAviso.dispose()); await esperar(0);
    }
    return null;
  } finally { await app.evaluate(() => { if (global.__e2eAviso) global.__e2eAviso.dispose(); }); await esperar(0); }
}

export const FLUXOS_NOTIFICACOES = [
  {
    id: 'fluxo-console-avisos-pequenos', tema: 'console', toca: ['main/fork/achievement-toast', 'renderer/fork/achievements/toast', 'main/fork/steam-friends'],
    descricao: 'Console: amigo, sessão e jogo novo abrem no aviso pequeno, da largura do conteúdo e sem corte, nos quatro estilos',
    rodar: avisosPequenos
  },
  {
    id: 'fluxo-console-print-por-tempo', tema: 'console', toca: ['main/fork/captures', 'main/fork/index'],
    descricao: 'Console: o print de tempos em tempos sai sozinho com o jogo aberto, aparece em Capturas e para ao desligar ou fechar o jogo',
    rodar: printPorTempo
  },
  {
    id: 'fluxo-console-print-conquista', tema: 'console', toca: ['main/fork/captures', ...TOCA],
    descricao: 'Console: a conquista gera o print com o aviso, limpo ou sem aviso, respeita o troféu mínimo e não repete numa leva',
    rodar: printNaConquista
  },
  {
    id: 'fluxo-console-print-de-fora', tema: 'console', toca: ['main/fork/capture', 'main/fork/notifications', 'main/fork/achievement-toast', 'renderer/fork/captures/capture-sound', 'main/fork/index'],
    descricao: 'Console: print feito por outro programa com o jogo aberto toca o som e mostra o aviso na hora, uma vez só',
    rodar: printDeFora
  },
  {
    id: 'fluxo-console-barra-volume', tema: 'console', toca: ['main/fork/volume-osd', 'renderer/fork/overlay/volume-osd', 'main/fork/console-boot'],
    descricao: 'Console: a barra de volume mostra o nível e o mudo, não pega o foco e some sozinha',
    rodar: barraDeVolume
  },
  {
    id: 'fluxo-console-conquista-leva', tema: 'console', toca: TOCA,
    descricao: 'Console: três conquistas juntas abrem empilhadas, com um som só e saída animada',
    rodar: levaDeConquistas
  },
  {
    id: 'fluxo-desk-conquista-aviso', tema: 'padrao', toca: TOCA,
    descricao: 'Desktop: a primeira conquista com o jogo aberto abre o aviso mesmo com Silenciar em jogo ligado',
    rodar: primeiraConquista
  },
  {
    id: 'fluxo-console-conquista-aviso', tema: 'console', toca: TOCA,
    descricao: 'Console: a primeira conquista com o jogo aberto abre o aviso mesmo com Silenciar em jogo ligado',
    rodar: primeiraConquista
  },
  {
    id: 'fluxo-console-notif-silenciar-em-jogo', tema: 'console', toca: ['renderer/fork/theme/console-notifications', 'main/fork/notifications', 'preload.js'],
    descricao: 'Console: a central tem Silenciar em jogo, alcançável pelo controle, e alterna a mesma chave dndInGame do Desktop',
    rodar: async (page, h) => {
      const { sleep, tecla } = h;
      const ler = () => page.evaluate(`boxshelf.fork.notificationsList({}).then(d => d.dndInGame)`);
      // open() exige (rootEl, engine): abre pelo sino do cabeçalho, o mesmo caminho da pessoa
      // o sino alterna: só clica se a central não estiver aberta (um caso anterior pode tê-la deixado aberta)
      await page.evaluate(`(() => { if (document.querySelector('.fkc-notif-layer:not([hidden])')) return; const b = document.querySelector('[data-tool="notif"]'); if (b) b.click(); })()`);
      // a central monta assíncrona (notificationsList pelo IPC): espera o botão até 6 s
      let tem = false; for (let t = 0; t < 30 && !tem; t++) { tem = await page.evaluate(`!!document.querySelector('[data-cdnd-game]')`); if (!tem) await sleep(200); }
      if (!tem) return 'a central do Console não tem Silenciar em jogo';
      const antes = await ler();
      // controle: do Não perturbe, direita chega ao Silenciar em jogo; OK alterna
      let foco = null;
      for (let i = 0; i < 4 && foco !== 'n-dnd-game'; i++) {
        foco = await page.evaluate(`(() => { const a = document.querySelector('.fx-focus'); return a && a.getAttribute('data-fx-id'); })()`);
        if (foco === 'n-dnd-game') break;
        await tecla(page, i < 2 ? 'ArrowUp' : 'ArrowRight'); await sleep(250);
      }
      if (foco !== 'n-dnd-game') return `o foco do controle não chega ao Silenciar em jogo (parou em ${foco})`;
      await tecla(page, 'Enter'); await sleep(700);
      const depois = await ler();
      if (depois === antes) return 'OK no Silenciar em jogo não mudou dndInGame';
      await tecla(page, 'Enter'); await sleep(700); // devolve o padrão para os casos seguintes
      const volta = await ler();
      await tecla(page, 'Escape'); await sleep(300);
      return volta === antes ? null : 'o segundo OK não devolveu dndInGame';
    }
  }
];
