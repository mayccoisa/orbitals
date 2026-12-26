// Vários emuladores por plataforma (docs/VARIOS-EMULADORES-PLAN.md) e o Guia por cima de um jogo aberto fora do Orbitals.
// Os "emuladores" são o mesmo programa C# mínimo, com o nome de cada um, na pasta isolada do teste: ele anota com que
// opções abriu, então o caso prova qual programa rodou de verdade, e não só o que a tela diz.
// O que NÃO prova: Eden e Ryujinx de verdade, controle físico e jogo em tela cheia exclusiva.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ate, clicar, inicio, nav, platDesk } from './fluxos.mjs';
import { bibConsole } from './fluxos-biblioteca.mjs';

const TOCA = ['main.js', 'main/fork/index', 'renderer/app.js', 'renderer/fork/util/emuladores', 'renderer/fork/layouts/manager', 'renderer/fork/desktop/desktop-game', 'renderer/fork/desktop/desktop-context-menu', 'renderer/fork/desktop/desktop-settings', 'renderer/fork/theme/console-game', 'renderer/fork/theme/console-settings'];
const PRINTS = process.env.EMULADORES_PRINTS || '';
const print = async (page, nome) => { if (PRINTS) { fs.mkdirSync(PRINTS, { recursive: true }); await page.waitForTimeout(350); await page.screenshot({ path: path.join(PRINTS, nome + '.png') }); } };
const JOGO = 'Jardim das Órbitas';
const CSC = path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
const FONTE = `using System; using System.Drawing; using System.IO; using System.Runtime.InteropServices; using System.Windows.Forms;
class P {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern IntPtr GetTopWindow(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint c);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool on);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  // o Windows não deixa um programa aberto por outro vir para a frente sozinho; um jogo aberto pela pessoa viria
  static void Frente(Form f) { uint eu = GetCurrentThreadId(), t = GetWindowThreadProcessId(GetForegroundWindow(), IntPtr.Zero); if (t != 0 && t != eu) AttachThreadInput(eu, t, true); BringWindowToTop(f.Handle); SetForegroundWindow(f.Handle); f.Activate(); if (t != 0 && t != eu) AttachThreadInput(eu, t, false); }
  [STAThread] static void Main(string[] a) {
    string exe = Application.ExecutablePath;
    if (a.Length > 1 && a[0] == "frente") { // quem está na frente e, entre as janelas pedidas, qual aparece primeiro
      string s = GetForegroundWindow().ToInt64() + " ";
      for (IntPtr h = GetTopWindow(IntPtr.Zero); h != IntPtr.Zero; h = GetWindow(h, 2)) for (int i = 1; i < a.Length; i++) if (h.ToInt64().ToString() == a[i]) s += a[i] + ",";
      Console.Write(s); return;
    }
    if (a.Length > 1 && a[0] == "foto") { SetProcessDPIAware(); Rectangle r = Screen.PrimaryScreen.Bounds; using (Bitmap b = new Bitmap(r.Width, r.Height)) { using (Graphics g = Graphics.FromImage(b)) g.CopyFromScreen(0, 0, 0, 0, r.Size); b.Save(a[1]); } return; }
    if (a.Length > 0 && a[0] == "tela") {
      SetProcessDPIAware(); Form f = new Form(); f.FormBorderStyle = FormBorderStyle.None; f.Bounds = Screen.PrimaryScreen.Bounds; f.StartPosition = FormStartPosition.Manual; f.BackColor = Color.FromArgb(24, 92, 60); f.Text = "Jogo aberto por fora";
      Label l = new Label(); l.Text = "JOGO ABERTO FORA DO ORBITALS (teste)"; l.ForeColor = Color.White; l.Font = new Font("Segoe UI", 40); l.Dock = DockStyle.Fill; l.TextAlign = ContentAlignment.MiddleCenter; f.Controls.Add(l);
      Timer t = new Timer(); t.Interval = 40000; t.Tick += delegate { f.Close(); }; t.Start();
      f.Shown += delegate { Frente(f); File.WriteAllText(exe + ".hwnd", f.Handle.ToInt64().ToString()); }; Application.Run(f); return;
    }
    File.AppendAllText(exe + ".log", string.Join("|", a) + "\\n"); System.Threading.Thread.Sleep(9000);
  }
}`;

export function emuladores(dados) {
  const base = path.join(dados, 'emus-e2e'), exes = { eden: path.join(base, 'Eden', 'eden.exe'), ryu: path.join(base, 'ryujinx-1.4.0-win_x64', 'publish', 'Ryujinx.exe') };
  if (!fs.existsSync(exes.eden)) {
    for (const e of Object.values(exes)) fs.mkdirSync(path.dirname(e), { recursive: true });
    const src = path.join(base, 'emu.cs'); fs.writeFileSync(src, FONTE);
    const icos = (process.env.EMULADORES_ICONES || '').split(';'); // .ico de cada um, só para o print sair com o ícone de verdade
    Object.values(exes).forEach((e, i) => execFileSync(CSC, ['/nologo', '/target:exe', '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', ...(icos[i] ? ['/win32icon:' + icos[i]] : []), '/out:' + e, src], { stdio: 'ignore', windowsHide: true }));
  }
  return exes;
}
export const aberturas = exe => { try { return fs.readFileSync(exe + '.log', 'utf8').trim().split('\n').filter(Boolean); } catch (e) { if (e.code !== 'ENOENT') throw e; return []; } };
export const configurar = (page, emulator, emulators) => page.evaluate(`(async () => { const c = BS_FORK_BRIDGE.getConfig(); Object.assign(c.systems.sw, ${JSON.stringify({ emulator, emulators })}); await boxshelf.saveConfig(c); await BS_FORK_BRIDGE.rescanLibrary(); })()`);
const gravado = dados => { const s = JSON.parse(fs.readFileSync(path.join(dados, 'config.json'), 'utf8')).systems.sw; return [path.basename(s.emulator || ''), ...(s.emulators || []).map(x => path.basename(x))].join(','); };
const cabe = (page, sel) => page.evaluate(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].find(x => x.getClientRects().length); if (!e) return 'não apareceu: ' + ${JSON.stringify(sel)};
  const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight + 1 ? 'fora da tela: ' + ${JSON.stringify(sel)} : e.scrollWidth > e.clientWidth + 1 ? 'texto cortado: ' + ${JSON.stringify(sel)} : null; })()`);

export async function abrirPagina(page, con) {
  if (con) {
    if (!(await ate(page, `!!(window.FORK_CONSOLE && FORK_CONSOLE.isMounted() && window.FORK_NOW_PLAYING === null)`, 15000))) return 'o Console não voltou depois do jogo';
    await page.waitForTimeout(500);
    for (let i = 0; i < 3 && (await page.evaluate(`!!document.querySelector('.fkg')`)); i++) { await page.keyboard.press('Escape'); await ate(page, `!document.querySelector('.fkg')`, 1500); }
    const m = await bibConsole(page, /^(Todos os jogos|All games)/); if (m) return m;
    try { await page.locator('.fkl-tile', { hasText: JOGO }).first().click({ timeout: 6000 }); } catch { return `não achei ${JOGO} na Biblioteca do Console`; }
    return (await ate(page, `!!document.querySelector('.fkg [data-play]')`, 5000)) ? null : 'a página do jogo não abriu no Console';
  }
  const m = (await inicio(page, 'recomp-hub')) || (await platDesk(page, 'sw')); if (m) return m;
  try { await page.locator('#forkHub .rc-card', { hasText: JOGO }).first().click({ timeout: 6000 }); } catch { return `não achei ${JOGO} no Desktop`; }
  return (await ate(page, `!!document.querySelector('.fkd-game [data-dg="play"], [data-dg="play"]')`, 5000)) ? null : 'a página do jogo não abriu no Desktop';
}
// espera o emulador falso anotar a abertura e o Orbitals voltar
export async function abriuCom(page, exe, antes) {
  for (let i = 0; i < 60 && aberturas(exe).length === antes; i++) await page.waitForTimeout(250);
  const l = aberturas(exe); if (l.length !== antes + 1) return `${path.basename(exe)} não abriu (${l.length - antes} aberturas)`;
  await ate(page, `window.FORK_NOW_PLAYING === null && !document.getElementById('app').classList.contains('launching')`, 20000);
  // o resumo da sessão sobe um pouco depois: fecha antes de seguir
  const resumo = `!!document.querySelector('.fkc-session-layer:not([hidden])')`; // só o Console mostra o resumo sozinho
  if ((await page.evaluate(`!!document.querySelector('.fkc')`)) && (await ate(page, resumo, 12000))) {
    const logo = await page.evaluate(`(document.querySelector('.fkc-session-layer img[src*="logos/"]') || {}).src || ''`);
    if (/logos\/pc\./.test(logo)) return 'o resumo da sessão mostra o logo do Windows num jogo de Switch';
    await page.waitForTimeout(1000); await page.keyboard.press('Escape'); // na volta do jogo a tela ignora os botões por 0,34 s de propósito (onReturnFromGameOrPanel), e o resumo pode surgir antes disso
    if (!(await ate(page, `!(${resumo})`, 3000))) return 'o resumo da sessão não fechou com Esc';
  }
  await page.waitForTimeout(800);
  return null;
}

async function jogarCom(page, { dados }, con) {
  const { eden, ryu } = emuladores(dados), seta = con ? '[data-play-with]' : '[data-dg="play-with"]', jogar = con ? '[data-play]' : '[data-dg="play"]';
  await page.evaluate(`window.FORK_LUCKY_THEME && FORK_LUCKY_THEME.deactivate()`); // o tema raro sorteado mudaria as cores do print
  await configurar(page, eden, []);
  let m = await abrirPagina(page, con); if (m) return m;
  if (await page.evaluate(`!!document.querySelector('${seta}')`)) return 'a setinha apareceu com um emulador só';
  await configurar(page, eden, [ryu]);
  m = (await abrirPagina(page, con)) || (await cabe(page, seta)); if (m) return m;
  const junto = await page.evaluate(`(() => { const a = document.querySelector('${jogar}').getBoundingClientRect(), b = document.querySelector('${seta}').getBoundingClientRect(); return { vao: Math.round(b.left - a.right), dif: Math.round(Math.abs(a.height - b.height)), cor: getComputedStyle(document.querySelector('${jogar}')).backgroundColor === getComputedStyle(document.querySelector('${seta}')).backgroundColor }; })()`);
  if (junto.vao < 1 || junto.vao > 8 || junto.dif > 1) return 'a setinha não está encostada no Jogar: ' + JSON.stringify(junto);
  await page.waitForTimeout(900);
  await print(page, `${con ? 'console' : 'desktop'}-1-jogar-com-setinha`);
  if (con) { // pelo controle: do Jogar, um passo para a direita chega na setinha
    for (let i = 0; i < 12 && !(await page.evaluate(`document.querySelector('[data-play]').classList.contains('fx-focus')`)); i++) { await page.keyboard.press(i < 6 ? 'ArrowUp' : 'ArrowLeft'); await page.waitForTimeout(150); }
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(250);
    if (!(await page.evaluate(`document.querySelector('[data-play-with]').classList.contains('fx-focus')`))) return 'a seta para a direita do controle não chegou na setinha';
    await page.keyboard.press('Enter');
  } else { m = await clicar(page, seta); if (m) return m; }
  const opcao = con ? '[data-cfo]' : '[data-emu]';
  if (!(await ate(page, `document.querySelectorAll('${opcao}').length === 2`, 3000))) return 'a lista não abriu com os dois emuladores';
  const nomes = await page.evaluate(`[...document.querySelectorAll('${opcao}')].map(e => e.textContent.replace(/\\s+/g, ' ').trim())`);
  if (!/Eden.*Padrão/.test(nomes[0]) || !/Ryujinx/.test(nomes[1]) || /Padrão/.test(nomes[1])) return 'opções erradas: ' + JSON.stringify(nomes);
  if (!(await ate(page, `(() => { const i = [...document.querySelectorAll('${opcao} .fk-emu-ico')]; return i.length === 2 && i.every(x => x.getBoundingClientRect().width >= 16 && x.naturalWidth > 0); })()`, 4000))) return 'emulador sem o ícone dele na lista';
  m = (await cabe(page, opcao + ':last-of-type')) ; if (m) return m;
  await print(page, `${con ? 'console' : 'desktop'}-2-escolher-emulador`);
  await page.keyboard.press('Escape');
  if (!(await ate(page, `!document.querySelector('${opcao}') && !!document.querySelector('${seta}')`, 2000))) return 'Esc fechou mais do que a lista, ou não fechou';
  await page.waitForTimeout(700);
  const nR = aberturas(ryu).length, nE = aberturas(eden).length;
  if (con) await page.keyboard.press('Enter'); else await page.locator(seta).click();
  await page.locator(`${opcao} >> nth=1`).click({ timeout: 4000 });
  if (con && !(await ate(page, `(() => { const e = document.querySelector('[data-fkcl-emu]'); return !!e && /Ryujinx\\.exe$/.test(e.dataset.exe) && !!e.querySelector('.fk-emu-ico'); })()`, 8000))) return 'a tela de início não mostra o ícone do Ryujinx';
  if (con) await print(page, 'console-5-iniciando');
  m = await abriuCom(page, ryu, nR); if (m) return 'Jogar com Ryujinx: ' + m;
  if (!/^--fullscreen\|.*Jardim/.test(aberturas(ryu).at(-1))) return 'o Ryujinx abriu com as opções erradas: ' + aberturas(ryu).at(-1);
  if (aberturas(eden).length !== nE) return 'escolher o Ryujinx abriu o Eden também';
  if (gravado(dados) !== 'eden.exe,Ryujinx.exe') return 'jogar com outro mudou o padrão: ' + gravado(dados);
  m = await abrirPagina(page, con); if (m) return m;
  m = (await clicar(page, jogar)) || (await abriuCom(page, eden, nE)); if (m) return 'Jogar no padrão: ' + m;
  return /^-f\|-g\|.*Jardim/.test(aberturas(eden).at(-1)) ? null : 'o Eden abriu com as opções erradas: ' + aberturas(eden).at(-1);
}

async function gerenciar(page, { app, dados }, con) {
  const { eden, ryu } = emuladores(dados);
  await configurar(page, eden, []);
  const abrir = async () => {
    if (con) {
      await page.evaluate(`(() => { FORK_MODAL.closeAll(); FORK_CONSOLE.goSection('settings'); })()`);
      if (!(await ate(page, `!!(window.FORK_CONSOLE_SETTINGS && FORK_CONSOLE_SETTINGS.open)`, 8000))) return 'as Configurações não carregaram';
      await page.evaluate(`FORK_CONSOLE_SETTINGS.open({ category: 'library' })`);
      for (const linha of ['.fkcs-row[data-cfg="openConsoles"]', '.fkcs-row[data-cfg="sys:sw"]']) { if (!(await ate(page, `!!document.querySelector('${linha}')`, 8000))) return 'sem a linha ' + linha; await page.waitForTimeout(400); const m = await clicar(page, linha); if (m) return m; }
      if (!(await ate(page, `!!document.querySelector('.fkcs-row[data-cfg="systems.emulators"]')`, 8000))) return 'a página do Switch não mostra Emuladores: ' + (await page.evaluate(`[...document.querySelectorAll('.fkcs-row')].slice(0, 6).map(e => e.textContent.trim().slice(0, 40)).join(' / ')`));
      return null;
    }
    const m = (await inicio(page, 'recomp-hub')) || (await nav(page, 'settings')) || (await clicar(page, '[data-ds-sec="library"]')); if (m) return m;
    return (await ate(page, `!!document.querySelector('[data-dn-emu="sw"]')`, 8000)) ? null : 'a linha do Switch não tem Emuladores';
  };
  const alvo = con ? '.fkcs-row[data-cfg="systems.emulators"]' : '[data-dn-emu="sw"]';
  // a janela nova ignora o clique por um instante, para o mesmo toque não valer duas vezes
  const escolher = async texto => { try { await page.waitForTimeout(600); await page.locator('[data-cfo]', { hasText: texto }).first().click({ timeout: 4000 }); return null; } catch { return 'sem a opção ' + texto; } };
  const quando = async quero => { for (let i = 0; i < 30 && gravado(dados) !== quero; i++) await page.waitForTimeout(150); return gravado(dados) === quero ? null : `gravou ${gravado(dados)}, esperava ${quero}`; };
  let m = await abrir(); if (m) return m;
  await page.waitForTimeout(600);
  await app.evaluate(({ dialog }, f) => { globalThis.__dlg = dialog.showOpenDialog; dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, ryu);
  try {
    m = (await clicar(page, alvo)) || (await escolher('Adicionar emulador')) || (await quando('eden.exe,Ryujinx.exe')); if (m) return 'adicionar: ' + m;
    await page.waitForTimeout(700);
    await print(page, `${con ? 'console' : 'desktop'}-3-configuracoes`);
    m = await clicar(page, alvo); if (m) return m;
    if (!(await ate(page, `document.querySelectorAll('[data-cfo]').length === 3`, 3000))) return 'a janela não lista os dois emuladores e Adicionar';
    if (!(await page.evaluate(`[...document.querySelectorAll('[data-cfo] .fk-emu-ico')].filter(x => x.naturalWidth > 0).length === 2`))) return 'o emulador recém-adicionado está sem o ícone dele';
    m = await cabe(page, '.fkcf-opts'); if (m) return m;
    await print(page, `${con ? 'console' : 'desktop'}-4-gerenciar`);
    m = (await escolher('Ryujinx')) || (await escolher('Usar como padrão')) || (await quando('Ryujinx.exe,eden.exe')); if (m) return 'trocar o padrão: ' + m;
    await page.waitForTimeout(700);
    m = (await clicar(page, alvo)) || (await escolher('Eden')) || (await escolher('Tirar da lista')) || (await quando('Ryujinx.exe')); if (m) return 'tirar: ' + m;
    return fs.existsSync(eden) ? null : 'tirar da lista apagou o emulador do disco';
  } finally { await app.evaluate(({ dialog }) => { dialog.showOpenDialog = globalThis.__dlg; }); await page.evaluate(`FORK_MODAL.closeAll()`); }
}

// Um "jogo" em tela cheia aberto por fora, na frente do Orbitals. O atalho abre o Guia por cima dele, sem trazer o Orbitals;
// de novo, fecha e o jogo volta a receber as teclas. Vale também com o Orbitals minimizado.
async function guiaSobreJogo(page, { app, dados, sleep }) {
  const { eden, ryu } = emuladores(dados), marca = ryu + '.hwnd';
  fs.rmSync(marca, { force: true });
  const jogo = spawn(ryu, ['tela'], { stdio: 'ignore' });
  const esperar = async f => { for (let i = 0; i < 40; i++) { const v = await f(); if (v) return v; await sleep(150); } return null; };
  try {
    const hwnd = await esperar(() => fs.existsSync(marca) && fs.readFileSync(marca, 'utf8')); if (!hwnd) return 'o jogo de teste não abriu';
    const janela = await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(x => /index\.html/.test(x.webContents.getURL())); return w.getNativeWindowHandle().readBigUInt64LE(0).toString(); });
    const guia = () => app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(x => /home\.html/.test(x.webContents.getURL())); return w && w.isVisible() ? w.getNativeWindowHandle().readBigUInt64LE(0).toString() : ''; });
    const frente = async () => { const [f, ordem] = execFileSync(eden, ['frente', hwnd, janela, (await guia()) || '1'], { windowsHide: true }).toString().split(' '); return { f, ordem: ordem.split(',').filter(Boolean) }; };
    const atalho = () => app.evaluate(() => { global.__e2eDeps.toggleGuide(); });
    for (const minimizado of [false, true]) {
      const caso = minimizado ? 'Orbitals minimizado' : 'Orbitals atrás do jogo';
      if (minimizado) await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(x => /index\.html/.test(x.webContents.getURL())).minimize());
      if (!(await esperar(async () => (await frente()).f === hwnd))) return `${caso}: o jogo de teste não ficou na frente (${JSON.stringify(await frente())})`;
      await atalho();
      const g = await esperar(guia); if (!g) return `${caso}: o Guia não abriu`;
      if (!(await esperar(async () => (await frente()).f === g))) return `${caso}: o Guia abriu sem receber as teclas (${JSON.stringify(await frente())}, Guia ${g})`;
      await sleep(700);
      const v = await frente();
      const area = await app.evaluate(({ BrowserWindow, screen }) => { const w = BrowserWindow.getAllWindows().find(x => /home\.html/.test(x.webContents.getURL())), b = w.getBounds(), d = screen.getDisplayMatching(b).bounds; return [b.height, d.height]; });
      if (area[0] < area[1]) return `${caso}: o Guia não cobre a tela inteira (${area.join(' de ')})`;
      if (v.ordem.indexOf(hwnd) !== v.ordem.indexOf(g) + 1) return `${caso}: o Orbitals entrou na frente do jogo (${JSON.stringify({ ...v, jogo: hwnd, orbitals: janela, guia: g })})`;
      if (minimizado && !(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(x => /index\.html/.test(x.webContents.getURL())).isMinimized()))) return 'o atalho restaurou o Orbitals';
      if (PRINTS && !minimizado) { fs.mkdirSync(PRINTS, { recursive: true }); execFileSync(eden, ['foto', path.join(PRINTS, 'guia-por-cima-do-jogo.png')], { windowsHide: true }); }
      await atalho();
      if (!(await esperar(async () => !(await app.evaluate(() => Object.values(global.__e2eCache || {}).some(m => /homemenu\.js$/.test(m.id) && m.exports.isOpen())))))) return `${caso}: o atalho não fechou o Guia`;
      if (!(await esperar(async () => (await frente()).f === hwnd))) return `${caso}: o foco não voltou ao jogo (${JSON.stringify(await frente())})`;
      await sleep(600);
    }
    return null;
  } finally { jogo.kill(); await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find(x => /index\.html/.test(x.webContents.getURL())); if (w.isMinimized()) w.restore(); }); }
}

const GUIA_TOCA = ['main.js', 'main/homemenu', 'main/padwatch', 'main/fork/guide-over-app'];
export const FLUXOS_EMULADORES = fs.existsSync(CSC) ? [
  { id: 'fluxo-desk-emuladores-jogar', tema: 'padrao', toca: TOCA, descricao: 'Desktop: com dois emuladores, a setinha do Jogar abre a lista; Jogar com Ryujinx abre o Ryujinx e Jogar abre o padrão', rodar: (p, h) => jogarCom(p, h, false) },
  { id: 'fluxo-desk-emuladores-config', tema: 'padrao', toca: TOCA, descricao: 'Desktop: Configurações adiciona um emulador, troca o padrão e tira da lista sem apagar do disco', rodar: (p, h) => gerenciar(p, h, false) },
  { id: 'fluxo-desk-guia-sobre-jogo', tema: 'padrao', janela: true, toca: GUIA_TOCA, descricao: 'Desktop: o atalho do Guia com um jogo aberto fora do Orbitals abre por cima dele e, ao fechar, devolve o foco', rodar: guiaSobreJogo },
  { id: 'fluxo-console-emuladores-jogar', tema: 'console', toca: TOCA, descricao: 'Console: pelo controle, a setinha do Jogar abre a lista; Jogar com Ryujinx abre o Ryujinx e Jogar abre o padrão', rodar: (p, h) => jogarCom(p, h, true) },
  { id: 'fluxo-console-emuladores-config', tema: 'console', toca: TOCA, descricao: 'Console: Configurações adiciona um emulador, troca o padrão e tira da lista sem apagar do disco', rodar: (p, h) => gerenciar(p, h, true) },
  { id: 'fluxo-console-guia-sobre-jogo', tema: 'console', janela: true, toca: GUIA_TOCA, descricao: 'Console: o atalho do Guia com um jogo aberto fora do Orbitals abre por cima dele e, ao fechar, devolve o foco', rodar: guiaSobreJogo }
] : [];
