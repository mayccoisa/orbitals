'use strict';
// [FORK] Progresso ao vivo dos downloads da Steam (docs/DOWNLOADS-AO-VIVO-PLAN.md). Um auxiliar pequeno, compilado no
// aparelho, pergunta à Steam aberta pela steamclient64.dll dela e escreve uma linha JSON por segundo. Só leitura. A função
// que dá o progresso é interna da Steam e é achada pelo próprio nome dentro da DLL; as que abrem a conexão têm posição
// fixa por versão de interface. Se algo não bate ou cai duas vezes, o auxiliar fica desligado na sessão e valem o
// appmanifest e o content_log.

const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { execFile, spawn } = require('child_process');

const FONTE = String.raw`using System; using System.Collections.Generic; using System.Globalization; using System.IO; using System.Runtime.InteropServices; using System.Text; using System.Threading; using Microsoft.Win32;
static class SteamLive {
  [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr LoadLibraryExW(string f, IntPtr h, uint fl);
  [DllImport("kernel32", CharSet = CharSet.Ansi)] static extern IntPtr GetProcAddress(IntPtr m, string n);
  [DllImport("kernel32")] static extern uint SetErrorMode(uint m);
  [DllImport("kernel32")] static extern IntPtr RtlLookupFunctionEntry(ulong pc, out ulong b, IntPtr h);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr Criar([MarshalAs(UnmanagedType.LPStr)] string v, IntPtr r);
  delegate int DInt(IntPtr t); delegate int DIntI(IntPtr t, int p); delegate IntPtr DPtrII(IntPtr t, int a, int b); delegate void DVoidII(IntPtr t, int a, int b);
  [return: MarshalAs(UnmanagedType.I1)] delegate bool DBoolI(IntPtr t, int p);
  [return: MarshalAs(UnmanagedType.I1)] delegate bool DBoolII(IntPtr t, int a, int b);
  [return: MarshalAs(UnmanagedType.I1)] delegate bool DInfo(IntPtr t, uint app, IntPtr buf);
  static T Metodo<T>(IntPtr o, int i) { return (T)(object)Marshal.GetDelegateForFunctionPointer(Marshal.ReadIntPtr(Marshal.ReadIntPtr(o), i * 8), typeof(T)); }

  // ---- a DLL carregada, para achar cada função pelo nome que ela mesma cita ----
  static long baseDll; static byte[] img; static readonly List<uint[]> secoes = new List<uint[]>(); // início, tamanho, permissões
  static void Mapear(IntPtr m) {
    baseDll = m.ToInt64(); int pe = Marshal.ReadInt32(m, 60), n = Marshal.ReadInt16(m, pe + 6), o = pe + 24 + Marshal.ReadInt16(m, pe + 20); img = new byte[Marshal.ReadInt32(m, pe + 80)];
    for (int i = 0; i < n; i++, o += 40) {
      uint tam = (uint)Marshal.ReadInt32(m, o + 8), ini = (uint)Marshal.ReadInt32(m, o + 12), fl = (uint)Marshal.ReadInt32(m, o + 36);
      if ((fl & 0x40000000) == 0 || (fl & 0x02000000) != 0 || ini + (long)tam > img.Length) continue;
      secoes.Add(new[] { ini, tam, fl }); Marshal.Copy(new IntPtr(baseDll + ini), img, (int)ini, (int)tam);
    }
  }
  static bool Dentro(long a, uint fl) { foreach (var s in secoes) if (a >= baseDll + s[0] && a + 8 <= baseDll + s[0] + s[1] && (s[2] & fl) == fl) return true; return false; }
  static HashSet<long> Textos(string t) {
    var b = Encoding.ASCII.GetBytes("\0" + t + "\0"); var r = new HashSet<long>();
    foreach (var s in secoes) { if ((s[2] & 0x20000000) != 0) continue; int fim = (int)(s[0] + s[1]) - b.Length; for (int i = (int)s[0]; i <= fim; i++) { int k = 0; while (k < b.Length && img[i + k] == b[k]) k++; if (k == b.Length) r.Add(i + 1); } }
    return r;
  }
  static int Achar(IntPtr obj, string nome) {
    var alvo = Textos(nome); long vt = Marshal.ReadIntPtr(obj).ToInt64(); int achou = -1; if (alvo.Count == 0) return -1;
    for (int i = 0; i < 256; i++) {
      if (!Dentro(vt + i * 8, 0x40000000)) break;
      long f = Marshal.ReadInt64(new IntPtr(vt + i * 8)); if (!Dentro(f, 0x20000000)) break;
      ulong mb; var fe = RtlLookupFunctionEntry((ulong)f, out mb, IntPtr.Zero); if (fe == IntPtr.Zero || (long)mb != baseDll) continue;
      int a = Marshal.ReadInt32(fe), z = Marshal.ReadInt32(fe, 4); if (a < 0 || z > img.Length) continue;
      for (int p = a; p + 7 <= z; p++) if ((img[p] & 0xFB) == 0x48 && img[p + 1] == 0x8D && (img[p + 2] & 0xC7) == 5 && alvo.Contains(p + 7 + (long)BitConverter.ToInt32(img, p + 3))) { if (achou >= 0) return -1; achou = i; break; }
    }
    return achou;
  }

  static int SteamPid() { return (int)(Registry.GetValue(@"HKEY_CURRENT_USER\Software\Valve\Steam\ActiveProcess", "pid", 0) ?? 0); }
  static bool Viva(int pid) { try { using (var p = System.Diagnostics.Process.GetProcessById(pid)) return !p.HasExited && p.ProcessName.ToLowerInvariant() == "steam"; } catch { return false; } }
  static int Sair(int c, string m) { Console.WriteLine("{\"erro\":\"" + m + "\"}"); return c; }

  static readonly object trava = new object(); static uint[] apps = new uint[0]; static bool acabou; static readonly AutoResetEvent acorda = new AutoResetEvent(false);
  static void Ouvir() {
    string l;
    while ((l = Console.In.ReadLine()) != null) {
      var p = l.Split(' ');
      lock (trava) {
        if (p[0] == "apps") { var n = new List<uint>(); uint v; for (int i = 1; i < p.Length && n.Count < 64; i++) if (uint.TryParse(p[i], out v) && v > 0) n.Add(v); apps = n.ToArray(); }
      }
      acorda.Set();
    }
    lock (trava) acabou = true; acorda.Set(); // o Orbitals fechou
    Thread.Sleep(2000); Environment.Exit(0); // a Steam travou no meio de uma chamada: sai assim mesmo
  }

  static int Main() {
    SetErrorMode(0x8003); // sem janela de erro do Windows
    try { return Rodar(); } catch (Exception x) { return Sair(7, x.GetType().Name); }
  }
  static int Rodar() {
    int pid = SteamPid(); if (pid == 0 || !Viva(pid)) return Sair(2, "steam-fechada");
    var dll = Path.Combine(Convert.ToString(Registry.GetValue(@"HKEY_CURRENT_USER\Software\Valve\Steam", "SteamPath", "")), "steamclient64.dll"); if (!Path.IsPathRooted(dll) || dll.StartsWith("//") || dll.StartsWith("\\\\") || !File.Exists(dll)) return Sair(3, "sem-dll");
    var m = LoadLibraryExW(Path.GetFullPath(dll), IntPtr.Zero, 0x900); var fp = m == IntPtr.Zero ? IntPtr.Zero : GetProcAddress(m, "CreateInterface"); if (fp == IntPtr.Zero) return Sair(3, "dll-nao-carregou");
    var criar = (Criar)Marshal.GetDelegateForFunctionPointer(fp, typeof(Criar)); var c = criar("SteamClient021", IntPtr.Zero); if (c == IntPtr.Zero) return Sair(4, "sem-cliente");
    int pipe = Metodo<DInt>(c, 0)(c); if (pipe == 0) return Sair(4, "sem-conexao"); int user = Metodo<DIntI>(c, 2)(c, pipe);
    try {
      if (user == 0) return Sair(4, "sem-usuario");
      Mapear(m); var e = criar("CLIENTENGINE_INTERFACE_VERSION005", IntPtr.Zero); if (e == IntPtr.Zero || !Metodo<DBoolII>(e, 7)(e, pipe, user)) return Sair(5, "interface-mudou");
      var g = Metodo<DPtrII>(e, 43)(e, user, pipe); if (g == IntPtr.Zero) return Sair(5, "interface-mudou");
      int iInfo = Achar(g, "GetUpdateInfo"); if (iInfo < 0) return Sair(6, "funcao-nao-achada");
      var info = Metodo<DInfo>(g, iInfo); var buf = Marshal.AllocHGlobal(4096);
      new Thread(Ouvir) { IsBackground = true }.Start();
      for (;;) {
        uint[] lista; lock (trava) { if (acabou) return 0; lista = apps; }
        if (SteamPid() != pid || !Viva(pid)) return Sair(2, "steam-fechada");
        var s = new StringBuilder("{\"apps\":{"); bool prim = true;
        foreach (var app in lista) {
          for (int k = 0; k < 4096; k += 8) Marshal.WriteInt64(buf, k, 0);
          if (!info(g, app, buf)) continue;
          s.Append(prim ? "" : ",").Append('"').Append(app).Append("\":[").Append((uint)Marshal.ReadInt32(buf, 4)).Append(',').Append(Marshal.ReadInt64(buf, 72)).Append(',').Append(Marshal.ReadInt64(buf, 64)).Append(']'); prim = false;
        }
        Console.WriteLine(s.Append("}}")); acorda.WaitOne(1000);
      }
    } finally { if (user != 0) Metodo<DVoidII>(c, 4)(c, pipe, user); Metodo<DBoolI>(c, 1)(c, pipe); }
  }
}
`;

const DEFINITIVOS = new Set([3, 5, 6]); // a Steam deste aparelho não serve: não adianta tentar de novo nesta sessão
const SAIDAS = new Set([0, 2, 4]); // fechado por nós, Steam fechada ou ainda sem login; o resto é queda
const TENTAR_MS = 15000, TENTAR_MAX_MS = 240000, SOBRA_MS = 15000, JANELA_MS = 10000, JANELA_ETA_MS = 60000, MAX_BYTES = 2 ** 50;

async function compilar(binDir, { exec = execFile } = {}) {
  const exe = path.join(binDir, `steam-live-${crypto.createHash('sha256').update(FONTE).digest('hex').slice(0, 12)}.exe`);
  if (await fsp.access(exe).then(() => true, () => false)) return exe;
  const csc = path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
  await fsp.access(csc);
  await fsp.mkdir(binDir, { recursive: true });
  for (const n of await fsp.readdir(binDir)) if (/^steam-live-.*\.(exe|cs)$/.test(n)) await fsp.rm(path.join(binDir, n), { force: true }).catch(() => { /* versão velha ainda aberta: sai na próxima */ });
  const cs = exe.replace(/\.exe$/, '.cs'), novo = exe.replace(/\.exe$/, '.novo.exe');
  await fsp.writeFile(cs, '﻿' + FONTE, 'utf8');
  await new Promise((ok, erro) => exec(csc, ['/nologo', '/target:exe', '/platform:x64', '/optimize+', `/out:${novo}`, cs], { windowsHide: true, timeout: 30000 }, (e, out) => (e ? erro(new Error(String(out || e.message).slice(0, 300))) : ok())));
  await fsp.rename(novo, exe);
  await fsp.rm(cs, { force: true });
  return exe;
}

// Lê uma linha do auxiliar. Número fora do possível quer dizer que a Steam mudou de formato: aquele jogo fica sem leitura.
function lerLinha(linha) {
  let o; try { o = JSON.parse(linha); } catch { return null; }
  if (!o || typeof o !== 'object') return null;
  if (o.erro) return { erro: String(o.erro).slice(0, 40) };
  const apps = new Map();
  for (const [id, v] of Object.entries(o.apps || {})) {
    if (!/^\d{1,10}$/.test(id) || !Array.isArray(v)) continue;
    const [estado, feito, total] = v.map(Number);
    if (!(estado & 1)) { apps.set(id, { rodando: false }); continue; }
    const bom = total > 0 && total < MAX_BYTES && feito >= 0 && feito <= total;
    apps.set(id, { rodando: true, fase: estado & 32 ? 'downloading' : estado & 4 ? 'verifying' : estado & (64 | 128) ? 'staging' : 'starting', feito: bom ? feito : 0, total: bom ? total : 0 });
  }
  return { apps };
}

// Velocidade pela média dos últimos segundos. O tempo que falta usa o último minuto: na média curta, uma oscilação da
// rede num download de verdade levou de 12 min para 57 h.
function createRitmo() {
  const hist = new Map();
  return {
    medir(id, feito, total, agora) {
      let h = hist.get(id);
      if (!h || feito < h[h.length - 1].feito || h[0].total !== total) hist.set(id, h = []);
      h.push({ t: agora, feito, total });
      while (h.length > 2 && agora - h[1].t >= JANELA_ETA_MS) h.shift();
      const media = ms => {
        let i = 0;
        while (i < h.length - 2 && agora - h[i + 1].t >= ms) i++;
        const dt = agora - h[i].t;
        return dt >= 2000 ? Math.round((feito - h[i].feito) * 1000 / dt) : 0;
      };
      const longa = media(JANELA_ETA_MS);
      return { bytesPerSec: media(JANELA_MS), etaSec: longa > 0 ? Math.round((total - feito) / longa) : 0 };
    },
    manter(ids) { for (const id of hist.keys()) if (!ids.has(id)) hist.delete(id); }
  };
}

function createSteamLive({ binDir, log = () => {}, onSample = () => {}, plataforma = process.platform, preparar = () => compilar(binDir), abrir = exe => spawn(exe, [], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }), agora = Date.now, sobraMs = SOBRA_MS } = {}) {
  let proc = null, abrindo = false, morto = plataforma !== 'win32', ids = [], ultima = null, tentarEm = 0, demora = TENTAR_MS, quedas = 0, ultimoErro = '', sobra = null, espera = null;
  const ritmo = createRitmo(), baixou = new Set();

  function escrever(txt) { if (proc && proc.stdin.writable) proc.stdin.write(txt + '\n'); }

  function receber(linha) {
    const r = lerLinha(linha);
    if (!r) return;
    if (r.erro) { if (r.erro !== ultimoErro) log('[fork:steam-live] auxiliar parou:', r.erro); ultimoErro = r.erro; return; }
    ultimoErro = ''; demora = TENTAR_MS;
    const t = agora();
    for (const [id, a] of r.apps) {
      if (!a.rodando) baixou.delete(id);
      else if (a.fase !== 'starting') baixou.add(id);
      else if (baixou.has(id)) a.fase = 'staging'; // "Committing": a gravação final vem depois do download, não é início
    }
    for (const [id, a] of r.apps) if (a.rodando && a.total) Object.assign(a, ritmo.medir(id, a.feito, a.total, t));
    ultima = { ...r, em: t };
    onSample(ultima);
  }

  function fechou(codigo) {
    proc = null;
    const tinha = !!ultima;
    ultima = null;
    ritmo.manter(new Set());
    if (!SAIDAS.has(codigo)) quedas++;
    if (DEFINITIVOS.has(codigo) || quedas > 1) { morto = true; log('[fork:steam-live] sem leitura ao vivo nesta sessão, código', codigo); }
    tentarEm = agora() + demora;
    if (ids.length && !morto) { clearTimeout(espera); espera = setTimeout(iniciar, demora); if (espera.unref) espera.unref(); }
    demora = Math.min(demora * 2, TENTAR_MAX_MS); // Steam fechada por horas não pode custar um processo a cada 15 s
    if (tinha) onSample(null);
  }

  async function iniciar() {
    if (proc || abrindo || morto || !ids.length || agora() < tentarEm) return;
    abrindo = true;
    try {
      const exe = await preparar();
      if (morto || !ids.length) return;
      const p = proc = abrir(exe);
      let resto = '';
      p.stdout.setEncoding('utf8');
      p.stdout.on('data', d => { const l = (resto + d).split(/\r?\n/); resto = l.pop().slice(-65536); for (const x of l) if (x && proc === p) receber(x); });
      p.stdin.on('error', e => log('[fork:steam-live] comando não chegou:', e.message));
      p.on('error', e => { log('[fork:steam-live] não abriu:', e.message); if (proc === p) fechou(3); });
      p.on('exit', c => { if (proc === p) fechou(c); });
      escrever('apps ' + ids.join(' '));
    } catch (e) {
      morto = true;
      log('[fork:steam-live] sem auxiliar, fica a leitura por arquivo:', e.message);
    } finally { abrindo = false; }
  }

  function parar() {
    clearTimeout(sobra); clearTimeout(espera);
    sobra = null;
    const p = proc;
    proc = null; ultima = null;
    ritmo.manter(new Set());
    if (p) { try { p.stdin.end(); } catch (e) { log('[fork:steam-live] fechar:', e.message); } const k = setTimeout(() => p.kill(), 3000); if (k.unref) k.unref(); p.once('exit', () => clearTimeout(k)); }
  }

  // Só fica aberto com jogo para acompanhar; a sobra evita abrir e fechar a cada troca de download.
  function setApps(novos) {
    const l = [...new Set((novos || []).map(String).filter(x => /^\d{1,10}$/.test(x)))].slice(0, 64);
    const mudou = l.join() !== ids.join();
    ids = l;
    ritmo.manter(new Set(l));
    if (!l.length) { if (proc && !sobra) { sobra = setTimeout(parar, sobraMs); if (sobra.unref) sobra.unref(); } return; }
    clearTimeout(sobra); sobra = null;
    if (proc) { if (mudou) escrever('apps ' + l.join(' ')); } else iniciar();
  }

  return {
    setApps,
    last: () => (ultima && agora() - ultima.em < 5000 ? ultima : null),
    dispose() { morto = true; ids = []; parar(); }
  };
}

module.exports = { createSteamLive, compilar, lerLinha, createRitmo };
