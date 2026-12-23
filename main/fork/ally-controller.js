'use strict';
// [FORK] Modo dos analógicos do ROG Ally (docs/ALLY-MODO-CONTROLE-PLAN.md, fatia 1).
// O Orbitals troca o modo direto no chip do controle, sem Armoury Crate nem Explorer: relatório de recurso HID 0x5A
// de 64 bytes na interface do fabricante (página FF31) que responde a 0x5A. Comando `5A D1 01 01 <modo>`, com
// 01 = controle e 03 = desktop (mouse). Confirmado no Ally X em 20/12/2026; o Ally comum (1ABE) aparece "em teste" (D8).
// O chip não informa o modo atual: `applied` é o último modo que o Orbitals mandou.
// D2/D5: ao ligar, sempre modo controle; a escolha Automático continua salva, Desktop escolhido na mão não volta.
// M1/M2 (22/12/2026, ÁREA SENSÍVEL: skill ally-botoes): com a tecla do Guia em F13 ou Ctrl+Shift+G, o chip passa a mandar F18 no M1 e F17 no M2 (bloco `5A D1 02 08 2C`, igual ao do
// Handheld Companion), sem Armoury Crate. O chip não informa o mapa: `keysBound` guarda se foi o Orbitals que mexeu nele.
// Fatia 2 (D1): no Automático, `setContext` recebe tema, jogo e área de trabalho e manda o modo que vale.

const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');

const MODES = ['controle', 'desktop', 'auto'];
const HW = { controle: 1, desktop: 3 };
const MODELS = { '1B4C': { model: 'ROG Ally X', tested: true }, '1ABE': { model: 'ROG Ally', tested: false } };
const BOOT_RETRY_MS = 5000;
const FAIL_PAUSE_MS = 60000;
const REAPPLY_RETRY_MS = [6000, 10000, 20000, 40000, 60000];
// O Armoury Crate regrava o M1/M2 com o perfil do jogo: as teclas vão de novo algumas vezes enquanto o jogo carrega
const GAME_START_MS = [5000, 20000, 60000];
const GAME_END_MS = [3000];
// O programa da ASUS reage à troca de janela e pode desfazer o modo escolhido no Guia (22/12/2026): a escolha é confirmada
// quando o Guia fecha ou o jogo abre, uma vez só e até 2 min depois dela
const CONFIRM_MS = [1000, 4000];
const CHOICE_TTL_MS = 120000;
const ARMOURY_MS = [3000, 10000]; // o Armoury Crate subiu ou caiu: o perfil dele chega ao controle alguns segundos depois
const HEAL_EVERY_MS = 60000;
const NO_ALLY_TRIES = 7; // todas as tentativas do boot (~2 min 20 s); tecla do M1/M2 escolhida num PC que nunca teve Ally: para de procurar
const NO_ALLY_MS = 120000; // e nunca antes disto: suspensões seguidas gastavam as tentativas em segundos
// caminho absoluto: por nome, um powershell.exe plantado na pasta atual rodaria no lugar do real
const PS_EXE = process.env.SystemRoot
  ? path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  : 'powershell.exe';

const CS_SOURCE = `
using System;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
public static class OrbitalsAllyHid {
  [StructLayout(LayoutKind.Sequential)] struct SP_DEVICE_INTERFACE_DATA { public int cbSize; public Guid g; public int flags; IntPtr r; }
  [StructLayout(LayoutKind.Sequential)] struct HIDD_ATTRIBUTES { public int Size; public ushort VendorID; public ushort ProductID; public ushort Version; }
  [StructLayout(LayoutKind.Sequential)] struct HIDP_CAPS { public ushort Usage; public ushort UsagePage; public ushort InLen; public ushort OutLen; public ushort FeatLen;
    [MarshalAs(UnmanagedType.ByValArray, SizeConst = 17)] public ushort[] Reserved; public ushort a, b, c, d, e, f, g, h, i, j; }
  [DllImport("hid.dll")] static extern void HidD_GetHidGuid(out Guid g);
  [DllImport("hid.dll")] static extern bool HidD_GetAttributes(SafeFileHandle h, ref HIDD_ATTRIBUTES a);
  [DllImport("hid.dll")] static extern bool HidD_GetPreparsedData(SafeFileHandle h, out IntPtr p);
  [DllImport("hid.dll")] static extern bool HidD_FreePreparsedData(IntPtr p);
  [DllImport("hid.dll")] static extern int HidP_GetCaps(IntPtr p, out HIDP_CAPS c);
  [DllImport("hid.dll")] static extern bool HidD_GetFeature(SafeFileHandle h, byte[] b, int len);
  [DllImport("hid.dll")] static extern bool HidD_SetFeature(SafeFileHandle h, byte[] b, int len);
  [DllImport("setupapi.dll", SetLastError = true)] static extern IntPtr SetupDiGetClassDevs(ref Guid g, IntPtr e, IntPtr w, int f);
  [DllImport("setupapi.dll", SetLastError = true)] static extern bool SetupDiEnumDeviceInterfaces(IntPtr s, IntPtr d, ref Guid g, int i, ref SP_DEVICE_INTERFACE_DATA did);
  [DllImport("setupapi.dll", SetLastError = true, CharSet = CharSet.Auto)] static extern bool SetupDiGetDeviceInterfaceDetail(IntPtr s, ref SP_DEVICE_INTERFACE_DATA did, IntPtr det, int size, out int req, IntPtr di);
  [DllImport("setupapi.dll")] static extern bool SetupDiDestroyDeviceInfoList(IntPtr s);
  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Auto)] static extern SafeFileHandle CreateFile(string n, uint a, uint s, IntPtr sa, uint c, uint f, IntPtr t);

  // "PID|caminho" da interface FF31 de 64 bytes do Ally/Ally X que responde ao relatório 0x5A; "" se não houver
  public static string Find() {
    Guid g; HidD_GetHidGuid(out g);
    IntPtr set = SetupDiGetClassDevs(ref g, IntPtr.Zero, IntPtr.Zero, 0x12);
    try {
      for (int i = 0; ; i++) {
        var did = new SP_DEVICE_INTERFACE_DATA(); did.cbSize = Marshal.SizeOf(did);
        if (!SetupDiEnumDeviceInterfaces(set, IntPtr.Zero, ref g, i, ref did)) break;
        int req; SetupDiGetDeviceInterfaceDetail(set, ref did, IntPtr.Zero, 0, out req, IntPtr.Zero);
        if (req <= 0) continue;
        IntPtr det = Marshal.AllocHGlobal(req);
        try {
          Marshal.WriteInt32(det, IntPtr.Size == 8 ? 8 : 6);
          if (!SetupDiGetDeviceInterfaceDetail(set, ref did, det, req, out req, IntPtr.Zero)) continue;
          string p = Marshal.PtrToStringAuto(new IntPtr(det.ToInt64() + 4));
          ushort pid; ushort page; ushort feat;
          using (var h = CreateFile(p, 0, 3, IntPtr.Zero, 3, 0, IntPtr.Zero)) {
            if (h.IsInvalid) continue;
            var a = new HIDD_ATTRIBUTES(); a.Size = Marshal.SizeOf(a);
            if (!HidD_GetAttributes(h, ref a) || a.VendorID != 0x0B05) continue;
            if (a.ProductID != 0x1B4C && a.ProductID != 0x1ABE) continue;
            IntPtr pp; HIDP_CAPS c = new HIDP_CAPS();
            if (!HidD_GetPreparsedData(h, out pp)) continue;
            HidP_GetCaps(pp, out c); HidD_FreePreparsedData(pp);
            pid = a.ProductID; page = c.UsagePage; feat = c.FeatLen;
          }
          if (page != 0xFF31 || feat != 64) continue;
          using (var h = CreateFile(p, 0xC0000000, 3, IntPtr.Zero, 3, 0, IntPtr.Zero)) {
            if (h.IsInvalid) continue;
            var buf = new byte[64]; buf[0] = 0x5A;
            if (HidD_GetFeature(h, buf, buf.Length)) return pid.ToString("X4") + "|" + p;
          }
        } finally { Marshal.FreeHGlobal(det); }
      }
    } finally { SetupDiDestroyDeviceInfoList(set); }
    return "";
  }

  // Teclas do M1 e do M2: 1 = Guia (M2 F17 0x28, M1 F18 0x30), 2 = as de fábrica (0x8E, 0x8F)
  public static string SetKeys(string p, int keys) {
    using (var h = CreateFile(p, 0xC0000000, 3, IntPtr.Zero, 3, 0, IntPtr.Zero)) {
      if (h.IsInvalid) return "open " + Marshal.GetLastWin32Error();
      var buf = new byte[64];
      buf[0] = 0x5A; buf[1] = 0xD1; buf[2] = 0x02; buf[3] = 0x08; buf[4] = 0x2C;
      byte m2 = (byte)(keys == 1 ? 0x28 : 0x8E), m1 = (byte)(keys == 1 ? 0x30 : 0x8F);
      buf[5] = 0x02; buf[7] = m2;    // M2 sozinho
      buf[27] = 0x02; buf[29] = m1;  // M1 sozinho
      if (keys == 2) { buf[16] = 0x02; buf[18] = m2; buf[38] = 0x02; buf[40] = m1; }
      return HidD_SetFeature(h, buf, buf.Length) ? "ok" : "setfeature " + Marshal.GetLastWin32Error();
    }
  }

  public static string SetMode(string p, byte mode) {
    using (var h = CreateFile(p, 0xC0000000, 3, IntPtr.Zero, 3, 0, IntPtr.Zero)) {
      if (h.IsInvalid) return "open " + Marshal.GetLastWin32Error();
      var buf = new byte[64];
      buf[0] = 0x5A; buf[1] = 0xD1; buf[2] = 0x01; buf[3] = 0x01; buf[4] = mode;
      return HidD_SetFeature(h, buf, buf.Length) ? "ok" : "setfeature " + Marshal.GetLastWin32Error();
    }
  }
}
`;

// Ajudante de um disparo: carrega o DLL já compilado (compila só na primeira vez) e responde uma linha JSON
const PS_HELPER = `
param([string]$Action = 'find', [int]$Mode = 0, [int]$Keys = 0)
$ErrorActionPreference = 'Stop'
$dll = '__DLL__'
$src = @'
__CS__
'@
$warn = ''
function Out-Json($o) { if ($warn) { $o.warn = $warn }; ConvertTo-Json $o -Compress }
try {
  if (-not ('OrbitalsAllyHid' -as [type])) {
    $cached = $false
    if (Test-Path -LiteralPath $dll) {
      # DLL estragado (cópia interrompida) é apagado e recompilado, em vez de travar a troca de modo para sempre
      try { Add-Type -Path $dll; $cached = [bool]('OrbitalsAllyHid' -as [type]) }
      catch { $warn = 'DLL em cache ilegível, recompilado'; Remove-Item -LiteralPath $dll -Force -ErrorAction SilentlyContinue }
    }
    if (-not $cached) {
      $own = $dll -replace '\\.dll$', ".$PID.dll"
      Add-Type -TypeDefinition $src -OutputAssembly $own -OutputType Library
      Add-Type -Path $own
      # cópia atômica: um .tmp e depois a troca de nome
      try { Copy-Item -LiteralPath $own -Destination "$dll.tmp" -Force; Move-Item -LiteralPath "$dll.tmp" -Destination $dll -Force }
      catch { $warn = 'cache do DLL falhou: ' + $_.Exception.Message }
    }
  }
  $found = [OrbitalsAllyHid]::Find()
  if (-not $found) { Out-Json @{ ok = $true; found = $false }; return }
  $pid4, $devPath = $found -split '\\|', 2
  if ($Action -eq 'keys') {
    # só o M1/M2, sem tocar no modo dos analógicos (jogo aberto)
    $k = [OrbitalsAllyHid]::SetKeys($devPath, $Keys)
    Out-Json @{ ok = $true; found = $true; pid = $pid4; keys = $k }
  } elseif ($Action -eq 'set') {
    $r = [OrbitalsAllyHid]::SetMode($devPath, [byte]$Mode)
    # trocar o modo pode devolver as teclas de fábrica: as do M1/M2 vão sempre depois dele
    $k = ''
    if ($r -eq 'ok' -and $Keys -gt 0) { $k = [OrbitalsAllyHid]::SetKeys($devPath, $Keys) }
    if ($r -eq 'ok') { Out-Json @{ ok = $true; found = $true; pid = $pid4; keys = $k } }
    else { Out-Json @{ ok = $false; found = $true; pid = $pid4; error = $r } }
  } else { Out-Json @{ ok = $true; found = $true; pid = $pid4 } }
} catch { Out-Json @{ ok = $false; found = $false; error = [string]$_.Exception.Message } }
`;

function psQuoteSingle(s) { return String(s || '').replace(/['\u2018-\u201B]/g, c => c + c); }

function normalizeMode(raw) { return MODES.includes(raw) ? raw : 'controle'; }

function parseHelperOutput(stdout) {
  const line = String(stdout || '').split(/\r?\n/).map(s => s.trim()).filter(s => s.startsWith('{')).pop();
  if (!line) return { ok: false, error: 'sem resposta do ajudante' };
  try {
    const r = JSON.parse(line);
    return {
      ok: !!r.ok,
      found: !!r.found,
      pid: typeof r.pid === 'string' && /^[0-9A-F]{4}$/.test(r.pid) ? r.pid : '',
      error: typeof r.error === 'string' ? r.error.slice(0, 200) : '',
      keys: typeof r.keys === 'string' ? r.keys.slice(0, 200) : '',
      warn: typeof r.warn === 'string' ? r.warn.slice(0, 200) : ''
    };
  } catch (e) {
    return { ok: false, error: 'resposta inválida: ' + e.message };
  }
}

function buildHelperScript(dllPath) {
  return PS_HELPER.replace('__DLL__', () => psQuoteSingle(dllPath)).replace('__CS__', () => CS_SOURCE);
}

function createPsHelper({ dataDir, log }) {
  const hash = crypto.createHash('sha1').update(CS_SOURCE + PS_HELPER).digest('hex').slice(0, 12);
  const dir = path.join(dataDir, 'ally');
  const dllPath = path.join(dir, `ally-${hash}.dll`);
  const ps1Path = path.join(dir, `ally-${hash}.ps1`);
  let ready = null;
  function ensureScript() {
    if (!ready) {
      ready = (async () => {
        await fsp.mkdir(dir, { recursive: true });
        for (const f of await fsp.readdir(dir)) {
          // (o DLL de compilação com o PID fica preso só enquanto o processo vive; a próxima abertura apaga)
          if (/^ally-.*\.(dll|ps1|tmp)$/i.test(f) && f !== path.basename(dllPath) && f !== path.basename(ps1Path)) await fsp.unlink(path.join(dir, f)).catch(e => log('[fork:ally] limpeza falhou:', f, e.message));
        }
        await fsp.writeFile(ps1Path, '\ufeff' + buildHelperScript(dllPath), 'utf8');
      })().catch(e => { ready = null; throw e; });
    }
    return ready;
  }
  return async function runHelper(action, mode, keys = 0) {
    await ensureScript();
    return new Promise(resolve => {
      execFile(PS_EXE, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', ps1Path, action, String(mode | 0), String(keys | 0)],
        { windowsHide: true, timeout: 20000 }, (err, stdout) => {
          const r = parseHelperOutput(stdout);
          if (err && !r.ok) r.error = err.killed ? 'tempo esgotado (20 s)' : (r.error || err.message);
          if (r.warn) log('[fork:ally] aviso do ajudante:', r.warn);
          resolve(r);
        });
    });
  };
}

function createAllyController(opts = {}) {
  const dataDir = opts.dataDir;
  const log = typeof opts.log === 'function' ? opts.log : () => {};
  // (fatia 3, D6) chamado quando o chip aceita um modo diferente do anterior: { hw, source: 'user'|'auto'|'boot', why }
  const onModeChanged = typeof opts.onModeChanged === 'function' ? opts.onModeChanged : () => {};
  // M1/M2 abrindo o Guia: guideKeys() diz se a tecla escolhida usa os botões; onKeys(ligado) avisa o que o chip manda agora
  let guideKeys = !!(typeof opts.guideKeys === 'function' && opts.guideKeys());
  const onKeys = typeof opts.onKeys === 'function' ? opts.onKeys : () => {};
  const guideHotkey = typeof opts.guideHotkey === 'function' ? opts.guideHotkey : () => 'outra'; // (só para o log)
  const platform = opts.platform || process.platform;
  const setTimer = opts.setTimer || ((fn, ms) => { const t = setTimeout(fn, ms); if (t.unref) t.unref(); return t; });
  const configFile = path.join(dataDir, 'ally-config.json');
  const helper = opts.runHelper || (platform === 'win32' ? createPsHelper({ dataDir, log }) : null);
  // erro lançado (disco cheio, antivírus segurando o script) vira resposta de falha: solto, matava o boot e os botões ficavam mudos
  const runHelper = helper && (async (...a) => {
    try { return await helper(...a); } catch (e) { return { ok: false, found: false, pid: '', error: e.message, keys: '' }; }
  });

  let config = loadConfig();
  let device = null;        // { pid, model, tested } quando achado
  let detected = false;     // já procurou ao menos uma vez
  let applied = '';         // último modo de hardware mandado com sucesso ('controle' | 'desktop')
  let chain = Promise.resolve();
  // pedido que ainda não começou: um pedido novo só troca o modo dele (repique no botão não enfileira PowerShells)
  let pendingApply = null;
  let wanted = { hw: '', why: '', force: false };
  // (fatia 2) o que o Automático olha: tema do Orbitals, jogo aberto e área de trabalho do Windows
  let ctx = { theme: 'console', inGame: false, onDesktop: false };
  let booted = false; // antes do modo controle do boot (D2), mudanças de contexto só ficam guardadas
  let lastFailAt = 0;
  let requested = ''; // último modo pedido ao chip (aplicado ou a caminho); volta a `applied` se o pedido falhar
  const now = opts.now || Date.now;

  function loadConfig() {
    try {
      // (config pequeno, lido uma vez na inicialização)
      if (fs.existsSync(configFile)) {
        const c = JSON.parse(fs.readFileSync(configFile, 'utf8'));
        return { mode: normalizeMode(c.mode), ...(c.keysBound === true ? { keysBound: true } : {}), ...(MODELS[c.seen] ? { seen: c.seen } : {}) };
      }
    } catch (e) {
      log('[fork:ally] config ilegível, usando o padrão:', e.message);
    }
    return { mode: 'controle' };
  }

  // uma gravação por vez (cliques seguidos não escrevem o mesmo .tmp juntos); grava sempre o config mais novo
  let saveChain = Promise.resolve();
  function saveConfig() {
    saveChain = saveChain.then(async () => {
      try {
        await fsp.mkdir(path.dirname(configFile), { recursive: true });
        const tmp = configFile + '.tmp';
        await fsp.writeFile(tmp, JSON.stringify(config, null, 2), 'utf8');
        await fsp.rename(tmp, configFile);
      } catch (e) {
        log('[fork:ally] falha ao salvar config:', e.message);
      }
    });
    return saveChain;
  }

  function noteDevice(r) {
    if (r && r.found && MODELS[r.pid]) {
      if (!device || device.pid !== r.pid) log('[fork:ally] controle encontrado:', MODELS[r.pid].model, r.pid);
      device = { pid: r.pid, ...MODELS[r.pid] };
      misses = 0;
      // lembrado entre aberturas: no boot o controle demora a aparecer, e uma procura vazia não prova que não há Ally
      if (config.seen !== r.pid) { config = { ...config, seen: r.pid }; saveConfig(); }
    } else if (r && r.ok && !misses++) missAt = now();
    // achado uma vez, continua valendo: na volta da suspensão o chip some por uns segundos, e "não tem Ally" travaria tudo até reabrir
  }

  let misses = 0, missAt = 0; // procuras vazias seguidas, e quando foi a primeira
  function noAlly() {
    if (device || config.seen || !detected) return false;
    return !(guideKeys || config.keysBound) || (misses >= NO_ALLY_TRIES && now() - missAt >= NO_ALLY_MS);
  }

  // Uma conversa com o chip por vez; o modo pedido por último é o que vale
  function queue(fn) {
    const next = chain.then(fn, fn);
    chain = next.catch(e => log('[fork:ally] tarefa falhou:', e.message));
    return next;
  }

  function detect() {
    if (!runHelper) { detected = true; return Promise.resolve(null); }
    return queue(async () => {
      const r = await runHelper('find', 0);
      // só uma resposta válida decide "tem ou não tem Ally"; falha do ajudante deixa procurar de novo
      if (r.ok) detected = true;
      else log('[fork:ally] procura falhou:', r.error);
      noteDevice(r);
      return device;
    });
  }

  // D1: jogo aberto → controle; área de trabalho do Windows → desktop; senão Console → controle e Desktop → desktop
  function autoTarget() {
    if (ctx.inGame) return 'controle';
    if (ctx.onDesktop) return 'desktop';
    return ctx.theme === 'padrao' ? 'desktop' : 'controle';
  }

  function hwModeFor(mode) {
    if (mode === 'auto') return autoTarget();
    return mode === 'desktop' ? 'desktop' : 'controle';
  }

  function setContext(patch, why) {
    const p = patch && typeof patch === 'object' ? patch : {};
    const next = { ...ctx };
    const wasInGame = ctx.inGame;
    if (p.theme === 'console' || p.theme === 'padrao') next.theme = p.theme;
    if (typeof p.inGame === 'boolean') next.inGame = p.inGame;
    if (typeof p.onDesktop === 'boolean') next.onDesktop = p.onDesktop;
    ctx = next;
    if (ctx.inGame !== wasInGame) { healAround(ctx.inGame); if (ctx.inGame) confirmChoice('jogo abriu'); }
    if (!booted || config.mode !== 'auto' || !runHelper) return Promise.resolve({ ok: true, skipped: true });
    const target = autoTarget();
    if (target === requested) return Promise.resolve({ ok: true, skipped: true }); // (foco repetido, mesmo modo já pedido)
    // depois de uma falha, mudança de contexto espera um pouco: foco e jogo não abrem um PowerShell atrás do outro
    if (lastFailAt && now() - lastFailAt < FAIL_PAUSE_MS) return Promise.resolve({ ok: false, reason: 'paused' });
    return applyHardware(target, `Automático: ${why || 'mudança'}`);
  }

  function applyHardware(hwMode, why, { force = false } = {}) {
    if (!runHelper) return Promise.resolve({ ok: false, reason: 'unsupported' });
    wanted = { hw: hwMode, why, force: wanted.force || force };
    requested = hwMode;
    if (pendingApply) return pendingApply;
    pendingApply = queue(async () => {
      pendingApply = null;
      const { hw, why: w, force: f } = wanted;
      wanted = { hw: '', why: '', force: false };
      if (noAlly()) return { ok: false, reason: 'no-device' };
      if (!f && applied === hw) return { ok: true, skipped: true };
      const t0 = Date.now();
      const keys = guideKeys ? 1 : (config.keysBound ? 2 : 0); // nunca mexe no M1/M2 de quem escolheu outra tecla
      const r = await (keys ? runHelper('set', HW[hw], keys) : runHelper('set', HW[hw]));
      noteDevice(r);
      if (!r.ok) {
        log('[fork:ally] falha ao mandar modo', hw, `(${w}):`, r.error);
        lastFailAt = now();
        if (requested === hw) requested = applied;
        if (r.found) detected = true;
        return { ok: false, reason: 'error', error: r.error };
      }
      detected = true;
      lastFailAt = 0;
      if (!r.found) {
        if (requested === hw) requested = applied;
        return { ok: false, reason: 'no-device' };
      }
      const keysFailed = !!keys && !(await noteKeys(keys, r));
      const prev = applied;
      applied = hw;
      log('[fork:ally] modo', hw, `aplicado (${w}) em ${Date.now() - t0} ms`);
      if (prev !== hw) {
        const source = /^Automático/.test(w) ? 'auto' : (/^ao ligar/.test(w) ? 'boot' : 'user');
        try { onModeChanged({ hw, source, why: w }); } catch (e) { log('[fork:ally] aviso de troca falhou:', e.message); }
      }
      return { ok: true, ...(keysFailed ? { keysFailed } : {}) };
    });
    return pendingApply;
  }

  async function noteKeys(keys, r) {
    if (r.keys && r.keys !== 'ok') { log('[fork:ally] M1/M2 não gravados no controle:', r.keys); return false; }
    log('[fork:ally] M1/M2:', keys === 1 ? 'abrem o Guia (F18 e F17)' : 'de volta ao padrão do aparelho');
    const { keysBound, ...rest } = config;
    config = keys === 1 ? { ...rest, keysBound: true } : rest;
    if (!!keysBound !== (keys === 1)) await saveConfig();
    try { onKeys(keys === 1); } catch (e) { log('[fork:ally] atalho do M1/M2 falhou:', e.message); }
    return true;
  }
  // Manda de novo o modo atual com as teclas: a escolha mudou, o aparelho voltou da suspensão ou o Armoury Crate mexeu nelas
  let reapplySeq = 0;
  async function insist(why, first) {
    const vez = ++reapplySeq; // um pedido novo aposenta as tentativas do anterior
    let r = first || await applyHardware(requested || applied || 'controle', why, { force: true });
    for (const ms of REAPPLY_RETRY_MS) {
      if ((r.ok && !r.keysFailed) || noAlly()) return r;
      await new Promise(res => setTimer(res, ms));
      if (vez !== reapplySeq) return r;
      // o modo de agora, não o do começo: a pessoa pode ter trocado no meio
      r = await applyHardware(requested || applied || hwModeFor(config.mode), why, { force: true });
    }
    return r;
  }

  // Só as teclas, sem mexer no modo dos analógicos
  let healPending = null, healedAt = 0, gameSeq = 0;
  function writeKeys(why) {
    if (!booted || !runHelper || !guideKeys || noAlly()) return Promise.resolve({ ok: true, skipped: true });
    if (healPending) return healPending;
    healPending = queue(async () => {
      healPending = null;
      if (!guideKeys) return { ok: true, skipped: true };
      healedAt = now();
      const r = await runHelper('keys', 0, 1);
      if (r.ok) detected = true;
      noteDevice(r);
      if (!r.ok || !r.found) { log('[fork:ally] M1/M2 não regravados', `(${why}):`, r.error || 'controle não encontrado'); return { ok: false }; }
      return { ok: await noteKeys(1, r) };
    });
    return healPending;
  }
  // Guia aberto pelo R3 ou volta ao Orbitals: se o M1/M2 foi trocado por fora, fica bom aqui
  function healKeys(why) {
    if (healedAt && now() - healedAt < HEAL_EVERY_MS) return Promise.resolve({ ok: true, skipped: true });
    return writeKeys(why);
  }
  function healAround(inGame) {
    const vez = ++gameSeq;
    if (!runHelper || !guideKeys) return;
    for (const ms of inGame ? GAME_START_MS : GAME_END_MS) {
      setTimer(() => { if (vez === gameSeq) writeKeys(inGame ? 'jogo aberto' : 'jogo fechado').catch(e => log('[fork:ally] M1/M2 falhou:', e.message)); }, ms);
    }
  }

  let choiceAt = 0;
  function confirmChoice(why) {
    if (!choiceAt || now() - choiceAt > CHOICE_TTL_MS) return;
    choiceAt = 0;
    for (const ms of CONFIRM_MS) {
      setTimer(() => { // (o modo de agora: se a pessoa escolheu outro no meio, vale o novo)
        applyHardware(hwModeFor(config.mode), `confirmação, ${why}`, { force: true }).catch(e => log('[fork:ally] confirmação falhou:', e.message));
      }, ms);
    }
  }
  const guideClosed = () => confirmChoice('Guia fechou');

  let stepSeq = 0;
  function rewriteSoon(why) {
    const vez = ++stepSeq;
    if (!runHelper || !guideKeys) return;
    for (const ms of ARMOURY_MS) setTimer(() => { if (vez === stepSeq) writeKeys(why).catch(e => log('[fork:ally] M1/M2 falhou:', e.message)); }, ms);
  }

  // PC sem Ally: as teclas F17 e F18, registradas ao abrir, voltam para o Windows
  function semAlly() {
    if (!guideKeys) return;
    try { onKeys(false); } catch (e) { log('[fork:ally] atalho do M1/M2 falhou:', e.message); }
  }

  function reapply(why) {
    if (!booted || !runHelper || (!guideKeys && !config.keysBound)) return Promise.resolve({ ok: true, skipped: true });
    if (noAlly()) misses = NO_ALLY_TRIES - 2; // "não tem Ally" ganha mais duas procuras na volta da suspensão, sem recomeçar tudo
    return insist(why);
  }
  function setGuideKeys(on) {
    if (guideKeys === !!on) return Promise.resolve({ ok: true, skipped: true });
    guideKeys = !!on;
    return reapply('tecla do Guia mudou');
  }

  function getState() {
    return {
      supported: !!runHelper,
      detected,
      available: !!device,
      model: device ? device.model : '',
      tested: device ? device.tested : false,
      mode: config.mode,
      applied,
      autoTarget: autoTarget()
    };
  }

  async function setMode(raw) {
    if (!MODES.includes(raw)) return { ok: false, reason: 'invalid', state: getState() };
    const changed = config.mode !== raw;
    if (changed) config = { ...config, mode: raw };
    // o pedido entra na fila na hora (a ordem dos cliques vale); a gravação vem depois
    // sempre ao chip, mesmo que `applied` diga que já está nesse modo: o Command Center troca por fora e o chip não conta
    choiceAt = now();
    const applying = applyHardware(hwModeFor(raw), 'escolha do usuário', { force: true });
    if (changed) await saveConfig();
    const r = await applying;
    return { ok: r.ok, reason: r.reason, state: getState() };
  }

  // D2/D5: ao ligar, modo controle. Desktop escolhido na mão não volta; Automático fica salvo.
  async function startup() {
    if (!runHelper) return { ok: false, reason: 'unsupported' };
    if (config.mode === 'desktop') {
      config = { ...config, mode: 'controle' };
      await saveConfig();
    }
    let r = await applyHardware('controle', 'ao ligar', { force: true });
    if (!r.ok && !noAlly()) {
      // o controle pode ainda não estar pronto logo no boot: uma segunda tentativa
      r = await new Promise(res => setTimer(() => applyHardware('controle', 'ao ligar, 2ª tentativa', { force: true }).then(res), BOOT_RETRY_MS));
    }
    booted = true;
    // nunca calado: foi a falta desta linha que escondeu o M1/M2 mudo na nightling.3
    if (r.ok && !guideKeys) log('[fork:ally] M1/M2 não abrem o Guia: a tecla do Guia é', guideHotkey(), '(para usar os botões, escolha F13 ou Ctrl+Shift+G em Botão do Guia)');
    if (!noAlly() && (!r.ok || r.keysFailed)) {
      insist('ao ligar, de novo', r).then(x => { if (noAlly()) semAlly(); else if (!x.ok) log('[fork:ally] controle não respondeu no boot; tento de novo no jogo, no Guia e na volta da suspensão'); })
        .catch(e => log('[fork:ally] tentativa do boot falhou:', e.message));
      return r;
    }
    if (r.reason === 'no-device') {
      log('[fork:ally] nenhum ROG Ally neste aparelho; troca de modo desligada');
      return r;
    }
    // D5: o Automático assume depois do modo controle do boot (ex.: o Orbitals abriu no modo Desktop)
    if (config.mode === 'auto' && autoTarget() !== 'controle') return applyHardware(autoTarget(), 'Automático: depois do boot');
    return r;
  }

  return { getState, setMode, detect, startup, setContext, setGuideKeys, reapply, rewriteSoon, healKeys, guideClosed };
}

module.exports = { createAllyController, parseHelperOutput, buildHelperScript };
