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
  static void Down(byte vk) { keybd_event(vk, 0, 1, UIntPtr.Zero); Thread.Sleep(40); }
  static void Up(byte vk) { keybd_event(vk, 0, 3, UIntPtr.Zero); Thread.Sleep(40); }
  public static int Main(string[] args) {
    BindingFlags f = BindingFlags.NonPublic | BindingFlags.Static;
    Type host = Assembly.GetExecutingAssembly().GetType("MeuHubShellHost");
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

// { status: 'ok' | 'ocupado' | 'falhou' | 'sem-csc', steps, keys, detalhe }
function testarTeclasVolume(source, { vezes = 1 } = {}) {
  const csc = process.platform === 'win32' ? findCsc() : '';
  if (!csc) return { status: 'sem-csc' };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-volume-'));
  try {
    fs.writeFileSync(path.join(dir, 'host.cs'), '\ufeff' + source);
    fs.writeFileSync(path.join(dir, 'probe.cs'), '\ufeff' + HARNESS);
    const exe = path.join(dir, 'probe.exe');
    execFileSync(csc, ['/nologo', '/main:VolumeKeysProbe', '/out:' + exe, path.join(dir, 'host.cs'), path.join(dir, 'probe.cs')], { windowsHide: true, timeout: 30000, encoding: 'utf8' });
    let out = '';
    for (let i = 0; i < vezes; i++) { // a 2ª vez só registra se a 1ª soltou as teclas ao sair
      try { out = execFileSync(exe, [path.join(dir, `log${i}.txt`)], { windowsHide: true, timeout: 15000, encoding: 'utf8' }); }
      catch (e) {
        if (e.status === 3) return { status: 'ocupado', vez: i + 1, detalhe: String(e.stdout || '').trim() };
        if (e.status === 4) return { status: 'falhou', detalhe: String(e.stdout || '').trim() };
        throw e;
      }
    }
    const campo = nome => ((new RegExp(`^${nome} (.*)$`, 'm').exec(out) || [])[1] || '').trim();
    return { status: 'ok', steps: campo('steps'), keys: campo('keys') };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

const ESPERADO = { steps: '0.22,0.18,1.00,0.00,1.00,0.00', keys: 'AF,AE,AF,AF,AF,AD' };

module.exports = { testarTeclasVolume, findCsc, ESPERADO };
