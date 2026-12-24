// Boot no modo Console: teclas de volume sem o Explorer e versão antiga que sobrou ao lado da nova (21/12/2026).
// O que prova: o guardião compilado recebe as teclas do Windows; e, dentro do Electron, com .lnk e .exe de verdade numa
// pasta temporária, os atalhos do portátil velho passam para o exe atual antes de ele sair, e o alvo do boot fica na
// versão mais nova.
// O que NÃO prova: os botões físicos do Ally, o login sem Explorer e a Lixeira do app empacotado (lista do dono).
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { testarTeclasVolume, findCsc, ESPERADO } = require('./teclas-volume.cjs');
const { apertarAtalho } = require('./apertar-atalho.cjs');
const M1_TOCA = ['main/fork/ally-guide', 'main/fork/ally-controller', 'main/fork/system-guide', 'main/fork/index', 'main.js', 'main/homemenu'];
const NOVA = '1.38.0-nightling.21', VELHA = '1.38.0-nightling.16';

function exeComVersao(csc, dir, nome, versao) {
  const src = path.join(dir, 'v.cs');
  fs.writeFileSync(src, `[assembly: System.Reflection.AssemblyProduct("Orbitals Game")]\n[assembly: System.Reflection.AssemblyInformationalVersion("${versao}")]\nclass P { static void Main() { } }\n`);
  const out = path.join(dir, nome);
  execFileSync(csc, ['/nologo', '/target:winexe', `/out:${out}`, src], { stdio: 'ignore', windowsHide: true });
  return out;
}

// M1/M2 do Ally: o Armoury Crate transforma o botão num atalho de teclado (hoje Ctrl+Shift+G; F13 é a opção do app). O
// caso grava o atalho pela tela, aperta a tecla no Windows e confere que o Guia abre e que a segunda vez fecha.
// O que NÃO prova: o botão físico e o Armoury Crate de pé sem o Explorer (ver a skill ally-botoes).
async function m1Guia(page, { app, sleep }) {
  const ate = async quer => {
    for (let i = 0; i < 25; i++) { if ((await page.evaluate('BS_FORK_BRIDGE.isGuideBlocked()')) === quer) return true; await sleep(200); }
    return false;
  };
  let testados = 0;
  const antes = await page.evaluate('boxshelf.fork.guideGetConfig().then(c => c.guideHotkey)');
  try {
    // F18 e F17 são o que o M1 e o M2 mandam com o controle gravado pelo Orbitals, com qualquer uma das duas opções salvas
    for (const [salvo, atalho] of [['Ctrl+Shift+G', 'Ctrl+Shift+G'], ['Ctrl+Shift+G', 'F18'], ['Ctrl+Shift+G', 'F17'], ['F13', 'F13'], ['F13', 'F18']]) {
      await page.evaluate(`boxshelf.fork.guideSetConfig({ guideHotkey: '${salvo}' })`);
      const estado = await app.evaluate(({ globalShortcut }, a) => {
        if (globalShortcut.isRegistered(a)) return 'nosso';
        const livre = globalShortcut.register(a, () => {});
        if (livre) globalShortcut.unregister(a);
        return livre ? 'livre' : 'ocupado';
      }, atalho.replace('Ctrl', 'CommandOrControl'));
      if (estado === 'livre') return `o app não registrou ${atalho} com ${salvo} salvo`;
      if (estado === 'ocupado') { console.warn(`[regressao] NÃO VERIFICADO, M1/M2 por ${atalho}: outro programa segura o atalho (Orbitals aberto?)`); continue; }
      testados++;
      apertarAtalho(atalho);
      if (!(await ate(true))) return `${atalho} (M1/M2) não abriu o Guia`;
      await sleep(1300); // o M1/M2 ignora a repetição de segurar por 1,1 s
      apertarAtalho(atalho);
      if (!(await ate(false))) return `${atalho} (M1/M2) de novo não fechou o Guia`;
      await sleep(1300);
    }
  } finally { await page.evaluate(`boxshelf.fork.guideSetConfig({ guideHotkey: ${JSON.stringify(antes)} })`); }
  return testados ? null : 'nenhum atalho do M1/M2 pôde ser testado: feche o Orbitals e rode de novo';
}

export const FLUXOS_BOOT = [
  { id: 'fluxo-console-m1-guia', tema: 'console', janela: true, toca: M1_TOCA, descricao: 'Console: a tecla que o Armoury Crate manda pelo M1/M2 abre o Guia e fecha na segunda vez', rodar: m1Guia },
  { id: 'fluxo-desk-m1-guia', tema: 'padrao', janela: true, toca: M1_TOCA, descricao: 'Desktop: a tecla que o Armoury Crate manda pelo M1/M2 abre o Guia e fecha na segunda vez', rodar: m1Guia },
  {
    id: 'fluxo-console-volume-sem-explorer', tema: 'console', janela: true, toca: ['main/fork/console-boot'],
    descricao: 'Boot console: o guardião recebe aumentar, diminuir e mudo do Windows, repete ao segurar e solta ao sair',
    rodar: async (page, { app }) => {
      const fonte = await app.evaluate(() => Object.values(global.__e2eCache).find(m => /main[\\/]fork[\\/]console-boot\.js$/.test(m.id)).exports.SHELL_HOST_CS);
      const r = testarTeclasVolume(fonte, { vezes: 2 });
      if (r.status === 'sem-csc' || (r.status === 'ocupado' && r.vez === 1)) { console.warn(`[regressao] NÃO VERIFICADO, teclas de volume: ${r.status} ${r.detalhe || ''}`); return null; }
      if (r.status !== 'ok') return `o guardião não registrou as teclas ou não as soltou ao sair (${r.status}: ${r.detalhe})`;
      if (r.keys !== ESPERADO.keys) return `teclas recebidas ${r.keys}, esperava ${ESPERADO.keys}`;
      return r.steps === ESPERADO.steps ? null : `passos do volume ${r.steps}, esperava ${ESPERADO.steps}`;
    }
  },
  {
    id: 'fluxo-desk-versao-antiga-sai', tema: 'padrao', toca: ['main/fork/old-version', 'main/fork/console-boot', 'main/fork/desktop-shortcut', 'main/fork/auto-updater'],
    descricao: 'Versão antiga ao lado do app em pasta: o atalho passa para o exe atual, o portátil sai e o boot fica na mais nova',
    rodar: async (page, { app }) => {
      const csc = process.platform === 'win32' ? findCsc() : '';
      if (!csc) { console.warn('[regressao] NÃO VERIFICADO, versão antiga: sem csc do .NET'); return null; }
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-regressao-versao-'));
      try {
        const nova = exeComVersao(csc, dir, 'Orbitals Game.exe', NOVA);
        const velha = exeComVersao(csc, dir, 'OrbitalsGame.exe', VELHA);
        const r = await app.evaluate(async ({ shell }, a) => {
          const mod = Object.values(global.__e2eCache).find(m => /main[\\/]fork[\\/]index\.js$/.test(m.id));
          const fsm = mod.require('fs'), pathm = mod.require('path');
          const { retireOldPortable } = mod.require('./old-version');
          const { createConsoleBootManager } = mod.require('./console-boot');
          const lnk = pathm.join(a.dir, 'Orbitals Game.lnk'), alheio = pathm.join(a.dir, 'Outro.lnk');
          shell.writeShortcutLink(lnk, 'create', { target: a.velha, cwd: a.dir });
          shell.writeShortcutLink(alheio, 'create', { target: a.alheio });
          const abrir = async (exe, versao) => { // cada versão que abre tenta gravar o alvo do boot
            const m = createConsoleBootManager({
              dataDir: a.dir, appRoot: a.dir, execPath: exe, appVersion: versao, isPackaged: true, platform: 'win32', argv: [],
              compilerAdapter: () => a.nova, explorerAdapter: { isShellRunning: async () => true }, powerAdapter: { getActiveScheme: async () => null },
              registryAdapter: { getShellValue: () => '"C:\\x\\MeuHubShellHost.exe" shell', setShellValue() {}, clearShellValue() {} }
            });
            await m.startup(); await new Promise(ok => setTimeout(ok, 150));
            return JSON.parse(fsm.readFileSync(pathm.join(a.dir, 'shell-host-target.json'), 'utf8')).exe;
          };
          const bootNova = await abrir(a.nova, a.NOVA);
          const bootVelha = await abrir(a.velha, a.VELHA);
          const opts = versao => ({
            execPath: a.nova, currentVersion: versao, isPackaged: true, portableExe: '', isolatedTest: false, shortcuts: [lnk, alheio],
            readShortcutLink: p => shell.readShortcutLink(p), writeShortcutLink: (p, op, o) => shell.writeShortcutLink(p, op, o),
            trashItem: async p => fsm.renameSync(p, p + '.lixeira') // não enche a Lixeira de quem roda a suíte
          });
          const maisNova = await retireOldPortable(opts('1.38.0-nightling.15')); // o portátil é o mais novo: fica
          const ficou = fsm.existsSync(a.velha);
          const saida = await retireOldPortable(opts(a.NOVA));
          return { bootNova, bootVelha, maisNova, ficou, saida, alvo: shell.readShortcutLink(lnk).target, outro: shell.readShortcutLink(alheio).target, sobrou: fsm.existsSync(a.velha) };
        }, { dir, nova, velha, NOVA, VELHA, alheio: path.join(process.env.WINDIR, 'System32', 'notepad.exe') });
        const longo = p => { try { return fs.realpathSync.native(String(p)); } catch { return String(p); } }; // Temp pode vir com o nome curto (NOMECO~1)
        const igual = (x, y) => longo(x).toLowerCase() === longo(y).toLowerCase();
        if (!igual(r.bootNova, nova)) return `a versão nova não assumiu o boot (${r.bootNova})`;
        if (!igual(r.bootVelha, nova)) return `a versão velha tomou o boot (${r.bootVelha})`;
        if (!r.ficou || r.maisNova.skipped !== 'not-older') return `um portátil mais novo seria removido: ${JSON.stringify(r.maisNova)}`;
        if (!igual(r.alvo, nova)) return `o atalho continua em ${r.alvo}`;
        if (!/notepad\.exe$/i.test(r.outro)) return `mexeu no atalho de outro programa (${r.outro})`;
        return r.sobrou || !r.saida.trashed ? `o portátil antigo ficou: ${JSON.stringify(r.saida)}` : null;
      } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
    }
  }
];
