'use strict';
// Condutor das teclas de volume do guardião (SHELL_HOST_CS), usado pelo teste de unidade e pelo roteiro.
// Compila o fonte REAL do guardião com um Main de teste, registra as teclas no Windows de verdade e aperta cada uma
// com keybd_event. No lugar de mudar o volume, anota o que chegou: o som da máquina de quem roda o teste não mexe.
// Se outro programa já segura as teclas (o próprio guardião, num boot console), responde ocupado e não aperta nada.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const HARNESS = `using System;
using System.Collections.Generic;
using System.Globalization;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
public static class VolumeKeysProbe {
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr h, int id, uint mods, uint vk);
  [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr h, int id);
  static bool Free(uint vk) { bool ok = RegisterHotKey(IntPtr.Zero, 0x77, 0, vk); if (ok) UnregisterHotKey(IntPtr.Zero, 0x77); return ok; }
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int vk);
  // Someone typing: with Shift, Ctrl, Alt or Win down, Windows delivers another combination and the key looks lost
  static bool Typing() { bool on = false; foreach (int vk in new int[] { 0x10, 0x11, 0x12, 0x5B, 0x5C }) if ((GetAsyncKeyState(vk) & 0x8001) != 0) on = true; return on; }
  static void Down(byte vk) { for (int i = 0; i < 400 && Typing(); i++) Thread.Sleep(50); keybd_event(vk, 0, 1, UIntPtr.Zero); Thread.Sleep(40); }
  static void Up(byte vk) { keybd_event(vk, 0, 3, UIntPtr.Zero); Thread.Sleep(40); }
  static bool explorer = false;
  // The keeper Orbitals starts itself (--volume-keys): keys held by someone else, Explorer coming up and leaving
  static int Keeper(Type host, BindingFlags f, string log) {
    if (!Free(0xAF) || !Free(0xAE) || !Free(0xAD)) { Console.WriteLine("busy"); return 3; }
    host.GetField("logPath", f).SetValue(null, log);
    List<string> got = new List<string>();
    Action<int> record = delegate(int vk) { lock (got) got.Add(vk.ToString("X2")); };
    host.GetField("onVolumeKey", f).SetValue(null, record);
    Func<bool> up = delegate() { return explorer; };
    host.GetField("explorerUp", f).SetValue(null, up);
    RegisterHotKey(IntPtr.Zero, 0x78, 0, 0xAF); // another program holds volume up
    Thread t = new Thread(delegate() { host.GetMethod("KeepVolumeKeys", f).Invoke(null, new object[] { System.Diagnostics.Process.GetCurrentProcess().Id }); });
    t.IsBackground = true; t.SetApartmentState(ApartmentState.STA); t.Start();
    Phase("preso", got, 1500);
    UnregisterHotKey(IntPtr.Zero, 0x78);
    Phase("solto", got, 4500);
    explorer = true; Thread.Sleep(4500);
    // with Explorer up the keys must be free again; pressing them here would change the real volume
    Console.WriteLine("explorer " + (Free(0xAF) && Free(0xAE) && Free(0xAD) ? "" : "held"));
    explorer = false;
    Phase("semExplorer", got, 4500);
    return 0;
  }
  // The level report (--volume-keys): silent for the first reading and with Explorer up, one line per change
  static int Level(Type host, BindingFlags f) {
    string level = "20 0";
    Func<string> read = delegate() { if (level == "") throw new Exception("sem saida de som"); return level; };
    host.GetField("readVolume", f).SetValue(null, read);
    Func<bool> want = delegate() { return !explorer; };
    Thread t = new Thread(delegate() { host.GetMethod("ReportVolume", f).Invoke(null, new object[] { want }); });
    t.IsBackground = true; t.Start();
    Thread.Sleep(700);
    level = "22 0"; Thread.Sleep(500);
    level = "22 1"; Thread.Sleep(500);
    host.GetField("volumePressed", f).SetValue(null, true); Thread.Sleep(500);
    level = ""; Thread.Sleep(400);            // a failed reading does not end the report
    level = "30 0"; Thread.Sleep(2600);
    explorer = true; Thread.Sleep(2500);
    level = "90 0"; Thread.Sleep(500);
    Console.WriteLine("real " + host.GetMethod("ReadVolume", f).Invoke(null, null));
    return 0;
  }
  static void Phase(string name, List<string> got, int wait) {
    Thread.Sleep(wait);
    lock (got) got.Clear();
    if (Free(0xAF)) { Console.WriteLine(name + " free"); return; } // nobody holds it: do not touch the real volume
    for (int i = 0; i < 5; i++) { // pressed while someone typed: the press does not count, do it again
      lock (got) got.Clear();
      Down(0xAF); bool typed = Typing(); Up(0xAF); Thread.Sleep(200);
      if (!typed) break;
    }
    lock (got) Console.WriteLine(name + " " + string.Join(",", got.ToArray()));
  }
  public static int Main(string[] args) {
    BindingFlags f = BindingFlags.NonPublic | BindingFlags.Static;
    Type host = Assembly.GetExecutingAssembly().GetType("MeuHubShellHost");
    if (args.Length > 1 && args[1] == "level") return Level(host, f);
    // one probe at a time: two test files pressing the same real keys would steal them from each other
    Mutex turn = new Mutex(false, "OrbitalsVolumeKeysProbe");
    try { turn.WaitOne(60000); } catch (AbandonedMutexException) { }
    if (args.Length > 1 && args[1] == "keeper") return Keeper(host, f, args[0]);
    MethodInfo next = host.GetMethod("NextVolume", f);
    List<string> steps = new List<string>();
    foreach (float[] c in new float[][] { new float[] { 0.20f, 0xAF }, new float[] { 0.20f, 0xAE }, new float[] { 0.99f, 0xAF }, new float[] { 0.01f, 0xAE }, new float[] { 1f, 0xAF }, new float[] { 0f, 0xAE } })
      steps.Add(((float)next.Invoke(null, new object[] { c[0], (int)c[1] })).ToString("0.00", CultureInfo.InvariantCulture));
    Console.WriteLine("steps " + string.Join(",", steps.ToArray()));

    // Checked apart from the guardian: a key held by another program is "busy", one the guardian missed is a failure
    if (!Free(0xAF) || !Free(0xAE) || !Free(0xAD)) { Console.WriteLine("busy"); return 3; }
    string log = args[0];
    host.GetField("logPath", f).SetValue(null, log);
    List<string> got = new List<string>();
    Action<int> record = delegate(int vk) { lock (got) got.Add(vk.ToString("X2")); };
    host.GetField("onVolumeKey", f).SetValue(null, record);
    host.GetMethod("StartVolumeKeys", f).Invoke(null, null);
    string line = "";
    for (int i = 0; i < 60 && line.IndexOf("mute=") < 0; i++) { Thread.Sleep(50); try { line = System.IO.File.ReadAllText(log); } catch { } }
    if (line.IndexOf("up=True down=True mute=True") < 0) { Console.WriteLine("failed " + line.Trim()); return 4; }
    Down(0xAF); Up(0xAF);
    Down(0xAE); Up(0xAE);
    Down(0xAF); Down(0xAF); Down(0xAF); Up(0xAF); // held: keeps raising
    Down(0xAD); Down(0xAD); Up(0xAD);             // held mute: only once
    Thread.Sleep(200);
    lock (got) Console.WriteLine("keys " + string.Join(",", got.ToArray()));
    return 0;
  }
}
`;

function findCsc() {
  const win = process.env.WINDIR || 'C:\\Windows';
  return ['Framework64', 'Framework'].map(d => path.join(win, 'Microsoft.NET', d, 'v4.0.30319', 'csc.exe')).find(p => fs.existsSync(p)) || '';
}

// Compila o guardião junto do condutor e roda fn(exe, pasta)
function comCondutor(source, fn) {
  const csc = process.platform === 'win32' ? findCsc() : '';
  if (!csc) return { status: 'sem-csc' };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-volume-'));
  try {
    fs.writeFileSync(path.join(dir, 'host.cs'), '\ufeff' + source);
    fs.writeFileSync(path.join(dir, 'probe.cs'), '\ufeff' + HARNESS);
    const exe = path.join(dir, 'probe.exe');
    execFileSync(csc, ['/nologo', '/main:VolumeKeysProbe', '/out:' + exe, path.join(dir, 'host.cs'), path.join(dir, 'probe.cs')], { windowsHide: true, timeout: 30000, encoding: 'utf8' });
    return fn(exe, dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

// Nível mandado ao Orbitals: { status, linhas, real } (não aperta tecla nem muda o volume)
function testarNivelVolume(source) {
  return comCondutor(source, (exe, dir) => {
    const out = execFileSync(exe, [path.join(dir, 'nivel.txt'), 'level'], { windowsHide: true, timeout: 60000, encoding: 'utf8' }).split(/\r?\n/).filter(Boolean);
    return { status: 'ok', linhas: out.filter(l => /^volume /.test(l)), real: out.find(l => /^real /.test(l)) || '' };
  });
}

// Vigia do volume (--volume-keys): { status, fases: { preso, solto, explorer, semExplorer } }
function testarVigiaVolume(source) { return esperandoAVez(() => vigia(source)); }
// Outro arquivo de teste pode estar com as teclas neste instante: espera a vez antes de dizer que estão ocupadas
function esperandoAVez(fn) {
  for (let i = 0; ; i++) {
    const r = fn();
    if (r.status !== 'ocupado' || (r.vez || 1) > 1 || i >= 12) return r;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000);
  }
}
function vigia(source) {
  return comCondutor(source, (exe, dir) => {
    let out;
    try { out = execFileSync(exe, [path.join(dir, 'vigia.txt'), 'keeper'], { windowsHide: true, timeout: 100000, encoding: 'utf8' }); } catch (e) {
      if (e.status === 3) return { status: 'ocupado', detalhe: 'teclas em uso por outro programa' };
      throw e;
    }
    const fases = {};
    for (const n of ['preso', 'solto', 'explorer', 'semExplorer']) fases[n] = ((new RegExp(`^${n} (.*)$`, 'm').exec(out) || [])[1] || '').trim();
    return { status: 'ok', fases };
  });
}

// { status: 'ok' | 'ocupado' | 'falhou' | 'sem-csc', steps, keys, detalhe }
function testarTeclasVolume(source, { vezes = 1 } = {}) { return esperandoAVez(() => teclasVolume(source, vezes)); }
function teclasVolume(source, vezes) {
  return comCondutor(source, (exe, dir) => {
    let out = '';
    for (let i = 0; i < vezes; i++) { // a 2ª vez só registra se a 1ª soltou as teclas ao sair
      try { out = execFileSync(exe, [path.join(dir, `log${i}.txt`)], { windowsHide: true, timeout: 75000, encoding: 'utf8' }); }
      catch (e) {
        if (e.status === 3) return { status: 'ocupado', vez: i + 1, detalhe: String(e.stdout || '').trim() };
        if (e.status === 4) return { status: 'falhou', detalhe: String(e.stdout || '').trim() };
        throw e;
      }
    }
    const campo = nome => ((new RegExp(`^${nome} (.*)$`, 'm').exec(out) || [])[1] || '').trim();
    return { status: 'ok', steps: campo('steps'), keys: campo('keys') };
  });
}

const ESPERADO = { steps: '0.22,0.18,1.00,0.00,1.00,0.00', keys: 'AF,AE,AF,AF,AF,AD' };

module.exports = { testarNivelVolume, testarTeclasVolume, testarVigiaVolume, findCsc, ESPERADO };
