'use strict';
// [FORK] Console Boot & Game Boost Engine (main/fork/console-boot.js)
// Inspired by Playhub's Gaming Mode architecture, tailored natively for Meu Hub (zero npm deps):
//   1. Console Boot Mode (HKCU Winlogon\Shell -> compiled GUI MeuHubShellHost.exe):
//      - Skips explorer.exe & heavy desktop startup apps at Windows sign-in, booting straight into Meu Hub.
//      - Hardware-level Shift key safe-mode bypass + force-desktop.flag + automatic 2.5s Desktop Watchdog
//        (if Meu Hub closes/crashes without Explorer running and Windows isn't shutting down, Explorer starts immediately).
//   2. Seamless Switch to Desktop ("Ir para a Área de Trabalho"):
//      - Starts explorer.exe on demand when booted in Console Mode, optionally restores deferred user Startup/Run apps,
//        shows the taskbar, and minimizes Meu Hub cleanly.
//   3. Automatic Game Boost during Gameplay:
//      - Disables Windows 11 EcoQoS / ProcessPowerThrottling (Control=1, State=0) + elevates priority on AC power.
//      - Switches Windows Power Plan to Ultimate / High Performance while playing and restores previous plan on exit.
//      - Ensures critical controller, audio, and multimedia scheduler services (GameInputSvc, XboxGipSvc, hidserv, MMCSS, Audiosrv).
//      - Optional qBittorrent download pause while playing + automatic resume on exit.
//   4. Custom Gaming Startup Apps & Auto-Hide Mouse Cursor support.

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const https = require('https');
const { execFile, execFileSync, spawn } = require('child_process');

const WINLOGON_SUBKEY = 'HKCU\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon';
const HIGH_PERF_GUID = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c';
const ULTIMATE_PERF_GUID = 'e9a42b02-d5df-448d-aa00-03f14749eb61';
const BALANCED_GUID = '381b4222-f694-41f0-9685-ff5bb260df2e';

const GAMING_SERVICES = [
  ['MMCSS', 'Multimedia Class Scheduler'],
  ['Audiosrv', 'Windows Audio'],
  ['AudioEndpointBuilder', 'Windows Audio Endpoint Builder'],
  ['hidserv', 'Human Interface Device Service'],
  ['GameInputSvc', 'GameInput Service'],
  ['XboxGipSvc', 'Xbox Accessory Management Service'],
  ['bthserv', 'Bluetooth Support Service'],
  ['BthAvctpSvc', 'Bluetooth AVCTP Service']
];

const BLOCKED_STARTUP_TOKENS = [
  'orbitalsgame', 'orbitals game', 'orbitals-game', 'meuhub', 'meu hub', 'meu-hub', 'boxshelf', 'meuhubshellhost', 'securityhealth'
];

const CMD_EXE = () => path.join(process.env.WINDIR || 'C:\\Windows', 'System32', 'cmd.exe');
// Arguments for spawn(cmd, ..., { windowsVerbatimArguments: true }). `cmd /s /c "<line>"` drops only the outer pair
// of quotes and runs <line> exactly, so paths with spaces and quoted Run entries survive. Without verbatim, Node
// escapes the inner quotes as \" (which cmd ignores) and, without /s, cmd strips the first and last quote itself.
function cmdStartArgs(line) {
  return ['/d', '/s', '/c', `"${line}"`];
}

const DEFAULT_CONFIG = {
  shellBootEnabled: false,
  restoreStartupAppsOnDesktop: true,
  gameBoostEnabled: true,
  highPerfPowerPlan: true,
  disableEcoQos: true,
  ensureGamingServices: true,
  pauseQbtOnGame: false,
  autoHideCursor: true,
  autoHideCursorMs: 1500,
  customStartupApps: [], // [{ id, name, path, args, startMinimized, enabled, aumid?, procName?, autoKey? }]
  autoDetectedStartup: [], // apps já oferecidos pela detecção automática ('armourycrate', 'lossless')
  storeAppBootDelaySec: 30 // [FORK] boot console: apps da Store (Armoury Crate) só 30 s depois da janela; ativados logo após o login, travam sem janela (14/12/2026)
};

// Self-contained C# 5 Win32 GUI Guardian (/target:winexe -> ZERO console flash at login!)
const SHELL_HOST_CS = `using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using Microsoft.Win32;

internal static class MeuHubShellHost {
  private const int VK_SHIFT = 0x10;
  private const int VK_LSHIFT = 0xA0;
  private const int VK_RSHIFT = 0xA1;
  private const int SM_SHUTTINGDOWN = 0x2000;
  private const string WINLOGON_KEY = @"Software\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon";

  [DllImport("user32.dll")]
  private static extern short GetAsyncKeyState(int vKey);

  [DllImport("user32.dll")]
  private static extern int GetSystemMetrics(int nIndex);

  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  private static extern IntPtr FindWindow(string lpClassName, string lpWindowName);

  private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

  [DllImport("user32.dll")]
  private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

  [DllImport("user32.dll")]
  private static extern bool IsWindowVisible(IntPtr hWnd);

  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  private static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

  [DllImport("user32.dll")]
  private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

  [DllImport("user32.dll")]
  private static extern bool BringWindowToTop(IntPtr hWnd);

  [DllImport("user32.dll")]
  private static extern bool SetForegroundWindow(IntPtr hWnd);

  [DllImport("user32.dll")]
  private static extern IntPtr GetForegroundWindow();

  [DllImport("user32.dll")]
  private static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);

  [ComImport, Guid("2e941141-7f97-4756-ba1d-9decde894a3d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  private interface IAppActMgr {
    int ActivateApplication([MarshalAs(UnmanagedType.LPWStr)] string id, [MarshalAs(UnmanagedType.LPWStr)] string args, int opts, out uint pid);
    int ActivateForFile(IntPtr a, IntPtr b, IntPtr c, out uint pid);
    int ActivateForProtocol(IntPtr a, IntPtr b, out uint pid);
  }

  [ComImport, Guid("45BA127D-10A8-46EA-8AB7-56EA9078943C")]
  private class AppActMgr { }

  private static int ActivateStoreApp(string aumid) {
    if (string.IsNullOrEmpty(aumid)) {
      try { Console.WriteLine("ERR 0x80070057 empty AUMID"); } catch { }
      return 1;
    }
    try {
      uint pid = 0;
      IAppActMgr m = (IAppActMgr)new AppActMgr();
      int hr = m.ActivateApplication(aumid, null, 2, out pid);
      if (hr != 0) Marshal.ThrowExceptionForHR(hr);
      try { Console.WriteLine("PID " + pid); } catch { }
      return 0;
    } catch (Exception e) {
      Exception ex = e;
      while (ex.InnerException != null) ex = ex.InnerException;
      int hr = Marshal.GetHRForException(ex);
      try { Console.WriteLine("ERR 0x" + hr.ToString("X8") + " " + (ex.Message ?? "")); } catch { }
      return 1;
    }
  }

  private const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
  private const string PENDING_RESTART_FLAG = "pending-restart.flag";
  private const string USER_QUIT_FLAG = "user-quit.flag";
  private const string UPDATE_RESULT = "result.json"; // data/update/result.json, written by the update helper when it is done
  private static string logPath = "";

  // data/bin/shell-host.log: every decision of the guardian (as the Windows shell it leaves no other trace)
  private static void Log(string msg) {
    try {
      if (string.IsNullOrEmpty(logPath)) return;
      FileInfo fi = new FileInfo(logPath);
      if (fi.Exists && fi.Length > 262144) File.Delete(logPath);
      File.AppendAllText(logPath, DateTime.Now.ToString("s") + " " + msg + Environment.NewLine);
    } catch { }
  }

  [DllImport("kernel32.dll", SetLastError = true)]
  private static extern IntPtr OpenProcess(uint access, bool inherit, int pid);

  [DllImport("kernel32.dll", SetLastError = true)]
  private static extern bool CloseHandle(IntPtr h);

  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
  private static extern bool QueryFullProcessImageName(IntPtr h, int flags, StringBuilder name, ref int size);

  private static string ImagePathOf(int pid) {
    IntPtr h = IntPtr.Zero;
    try {
      h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
      if (h == IntPtr.Zero) return "";
      StringBuilder sb = new StringBuilder(1024);
      int size = sb.Capacity;
      if (!QueryFullProcessImageName(h, 0, sb, ref size)) return "";
      return sb.ToString(0, size);
    } catch {
      return "";
    } finally {
      if (h != IntPtr.Zero) CloseHandle(h);
    }
  }

  // Exact match only: the same full exe path as the shell target and never the process that just exited.
  // (The old match took ANY process with the same name, so an Electron child still closing kept the guardian waiting.)
  private static Process FindRelaunchedOrbitals(string exe, int exitedPid) {
    string want;
    try { want = Path.GetFullPath(exe); } catch { want = exe; }
    Process[] list;
    try { list = Process.GetProcessesByName(Path.GetFileNameWithoutExtension(exe)); } catch { return null; }
    if (list == null) return null;
    foreach (Process p in list) {
      try {
        if (p.Id == exitedPid) continue;
        string img = ImagePathOf(p.Id);
        if (img.Length > 0 && string.Equals(img, want, StringComparison.OrdinalIgnoreCase)) return p;
      } catch { }
    }
    return null;
  }

  private static bool IsFreshFlag(string file, int maxSeconds) {
    try {
      if (!File.Exists(file)) return false;
      double age = (DateTime.UtcNow - File.GetLastWriteTimeUtc(file)).TotalSeconds;
      return age >= -5 && age <= maxSeconds;
    } catch {
      return false;
    }
  }

  // One-shot: reads and deletes the flag.
  private static bool TakeFlag(string file, int maxSeconds) {
    bool fresh = IsFreshFlag(file, maxSeconds);
    try { if (File.Exists(file)) File.Delete(file); } catch { }
    return fresh;
  }

  private static void WaitForShell(int ms) {
    for (int t = 0; t < ms; t += 250) {
      if (IsExplorerShellRunning() || IsShuttingDown()) return;
      Thread.Sleep(250);
    }
  }

  // Starts Explorer and waits for the taskbar, so a shell restart right after this finds the desktop already up.
  private static void EnsureExplorer() {
    if (IsShuttingDown() || IsExplorerShellRunning()) return;
    StartExplorerShell();
    WaitForShell(15000);
  }

  private static Process LaunchHub(string exe, string appArgs, string cwd) {
    try {
      ProcessStartInfo psi = new ProcessStartInfo {
        FileName = exe,
        Arguments = string.IsNullOrEmpty(appArgs) ? "--console-shell-boot" : (appArgs + " --console-shell-boot"),
        WorkingDirectory = (!string.IsNullOrEmpty(cwd) && Directory.Exists(cwd)) ? cwd : Path.GetDirectoryName(exe),
        UseShellExecute = false
      };
      return Process.Start(psi);
    } catch {
      return null;
    }
  }

  private static bool IsShiftHeld() {
    return ((GetAsyncKeyState(VK_SHIFT) & 0x8000) != 0)
        || ((GetAsyncKeyState(VK_LSHIFT) & 0x8000) != 0)
        || ((GetAsyncKeyState(VK_RSHIFT) & 0x8000) != 0);
  }

  private static bool IsShuttingDown() {
    try { return GetSystemMetrics(SM_SHUTTINGDOWN) != 0; } catch { return false; }
  }

  private static bool IsExplorerShellRunning() {
    try { return FindWindow("Shell_TrayWnd", null) != IntPtr.Zero; } catch { return false; }
  }

  private static long FindVisibleStoreWindow(string titleNeedle) {
    if (string.IsNullOrEmpty(titleNeedle)) return 0;
    string needle = titleNeedle.Trim();
    if (needle.Length == 0) return 0;
    long found = 0;
    EnumWindows(delegate(IntPtr hWnd, IntPtr lParam) {
      try {
        if (!IsWindowVisible(hWnd)) return true;
        StringBuilder cls = new StringBuilder(128);
        if (GetClassName(hWnd, cls, cls.Capacity) <= 0) return true;
        string c = cls.ToString();
        if (!string.Equals(c, "Windows.UI.Core.CoreWindow", StringComparison.OrdinalIgnoreCase)
            && !string.Equals(c, "ApplicationFrameWindow", StringComparison.OrdinalIgnoreCase)) {
          return true;
        }
        StringBuilder ttl = new StringBuilder(512);
        if (GetWindowText(hWnd, ttl, ttl.Capacity) <= 0) return true;
        if (ttl.ToString().IndexOf(needle, StringComparison.OrdinalIgnoreCase) >= 0) {
          found = hWnd.ToInt64();
          return false;
        }
      } catch { }
      return true;
    }, IntPtr.Zero);
    return found;
  }

  private static bool BringWindowFront(long rawHwnd) {
    if (rawHwnd <= 0) return false;
    try {
      IntPtr h = new IntPtr(rawHwnd);
      ShowWindow(h, 9); // SW_RESTORE
      ShowWindow(h, 5); // SW_SHOW
      BringWindowToTop(h);
      SetForegroundWindow(h);
      if (GetForegroundWindow() != h) {
        keybd_event(0x87, 0, 0, UIntPtr.Zero); // F24 down
        keybd_event(0x87, 0, 2, UIntPtr.Zero); // F24 up
        ShowWindow(h, 5);
        BringWindowToTop(h);
        SetForegroundWindow(h);
      }
      return GetForegroundWindow() == h;
    } catch {
      return false;
    }
  }

  private static void StartExplorerShell() {
    try {
      if (IsExplorerShellRunning()) return;
      string winDir = Environment.GetFolderPath(Environment.SpecialFolder.Windows);
      string exp = Path.Combine(winDir, "explorer.exe");
      if (!File.Exists(exp)) exp = "explorer.exe";
      Process.Start(new ProcessStartInfo {
        FileName = exp,
        UseShellExecute = true
      });
    } catch { }
  }

  // Volume keys while there is no Explorer: Explorer is who turns the volume keys (the ROG Ally's buttons included) into
  // a volume change, so without it they do nothing. The guardian takes them from sign-in, before Orbitals even draws,
  // and Windows releases them when it exits (as soon as Explorer is up), so the two never act on the same press.
  private const int VK_VOLUME_MUTE = 0xAD;
  private const int VK_VOLUME_DOWN = 0xAE;
  private const int VK_VOLUME_UP = 0xAF;
  private const uint MOD_NOREPEAT = 0x4000;
  private const uint WM_HOTKEY = 0x0312;
  private const float VOLUME_STEP = 0.02f; // same step as Windows

  [StructLayout(LayoutKind.Sequential)]
  private struct MSG { public IntPtr hwnd; public uint message; public IntPtr wParam; public IntPtr lParam; public uint time; public int x; public int y; }

  [DllImport("user32.dll", SetLastError = true)]
  private static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);

  [DllImport("user32.dll")]
  private static extern bool UnregisterHotKey(IntPtr hWnd, int id);

  [DllImport("user32.dll")]
  private static extern UIntPtr SetTimer(IntPtr hWnd, UIntPtr id, uint ms, IntPtr fn);

  [DllImport("user32.dll")]
  private static extern int GetMessage(out MSG msg, IntPtr hWnd, uint min, uint max);

  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
  private class MMDeviceEnumerator { }

  [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  private interface IMMDeviceEnumerator {
    [PreserveSig] int EnumAudioEndpoints(int flow, int mask, out IntPtr devices);
    [PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out IMMDevice device);
  }

  [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  private interface IMMDevice {
    [PreserveSig] int Activate(ref Guid iid, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object itf);
  }

  [ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  private interface IAudioEndpointVolume {
    [PreserveSig] int RegisterControlChangeNotify(IntPtr n);
    [PreserveSig] int UnregisterControlChangeNotify(IntPtr n);
    [PreserveSig] int GetChannelCount(out uint n);
    [PreserveSig] int SetMasterVolumeLevel(float db, ref Guid ctx);
    [PreserveSig] int SetMasterVolumeLevelScalar(float level, ref Guid ctx);
    [PreserveSig] int GetMasterVolumeLevel(out float db);
    [PreserveSig] int GetMasterVolumeLevelScalar(out float level);
    [PreserveSig] int SetChannelVolumeLevel(uint ch, float db, ref Guid ctx);
    [PreserveSig] int SetChannelVolumeLevelScalar(uint ch, float level, ref Guid ctx);
    [PreserveSig] int GetChannelVolumeLevel(uint ch, out float db);
    [PreserveSig] int GetChannelVolumeLevelScalar(uint ch, out float level);
    [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid ctx);
    [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
  }

  private static float NextVolume(float level, int vk) {
    return Math.Max(0f, Math.Min(1f, level + (vk == VK_VOLUME_UP ? VOLUME_STEP : -VOLUME_STEP)));
  }

  private static Action<int> onVolumeKey = ApplyVolumeKey; // the test swaps it, so it never changes the real volume

  // The default output is looked up on every press: headphones or the TV may have been connected since the last one.
  private static void ApplyVolumeKey(int vk) {
    object en = null, ep = null;
    IMMDevice dev = null;
    try {
      en = new MMDeviceEnumerator();
      Marshal.ThrowExceptionForHR(((IMMDeviceEnumerator)en).GetDefaultAudioEndpoint(0, 1, out dev));
      Guid iid = typeof(IAudioEndpointVolume).GUID;
      Marshal.ThrowExceptionForHR(dev.Activate(ref iid, 23, IntPtr.Zero, out ep));
      IAudioEndpointVolume vol = (IAudioEndpointVolume)ep;
      Guid ctx = Guid.Empty;
      if (vk == VK_VOLUME_MUTE) {
        bool muted;
        Marshal.ThrowExceptionForHR(vol.GetMute(out muted));
        Marshal.ThrowExceptionForHR(vol.SetMute(!muted, ref ctx));
        return;
      }
      float level;
      Marshal.ThrowExceptionForHR(vol.GetMasterVolumeLevelScalar(out level));
      Marshal.ThrowExceptionForHR(vol.SetMasterVolumeLevelScalar(NextVolume(level, vk), ref ctx));
      if (vk == VK_VOLUME_UP) vol.SetMute(false, ref ctx);
    } catch (Exception e) {
      Log("volume key failed: " + e.Message);
    } finally {
      if (ep != null) Marshal.ReleaseComObject(ep);
      if (dev != null) Marshal.ReleaseComObject(dev);
      if (en != null) Marshal.ReleaseComObject(en);
    }
  }

  // Tells Orbitals the level after each change, so it draws the bar Explorer would. It only reads, on a thread of its own:
  // the volume keys never depend on it, and any program changing the volume (the sign-in guardian included) is seen.
  private static Func<string> readVolume = ReadVolume; // the test swaps it
  private static volatile bool volumePressed; // at 0 or 100 a press changes nothing, and the bar shows all the same

  private static string ReadVolume() {
    object en = null, ep = null;
    IMMDevice dev = null;
    try {
      en = new MMDeviceEnumerator();
      if (((IMMDeviceEnumerator)en).GetDefaultAudioEndpoint(0, 1, out dev) != 0 || dev == null) return "";
      Guid iid = typeof(IAudioEndpointVolume).GUID;
      if (dev.Activate(ref iid, 23, IntPtr.Zero, out ep) != 0) return "";
      float level;
      bool muted;
      IAudioEndpointVolume vol = (IAudioEndpointVolume)ep;
      if (vol.GetMasterVolumeLevelScalar(out level) != 0 || vol.GetMute(out muted) != 0) return "";
      return ((int)Math.Round(level * 100)) + " " + (muted ? "1" : "0");
    } finally {
      if (ep != null) Marshal.ReleaseComObject(ep);
      if (dev != null) Marshal.ReleaseComObject(dev);
      if (en != null) Marshal.ReleaseComObject(en);
    }
  }

  // A failed reading (no output device, say) is tried again later: it never ends the report nor touches the keys
  private static void ReportVolume(Func<bool> want) {
    string last = "", failed = "";
    bool on = false;
    int checkedAt = Environment.TickCount - 5000;
    while (true) {
      int pause = 1000;
      try {
        if (Environment.TickCount - checkedAt >= 2000) {
          checkedAt = Environment.TickCount;
          bool was = on;
          on = want();
          if (on != was) last = "";
        }
        if (on) {
          pause = 150;
          bool pressed = volumePressed;
          volumePressed = false;
          string now = readVolume();
          if (now != "" && (now != last || pressed)) {
            if (last != "" || pressed) { Console.Out.WriteLine("volume " + now); Console.Out.Flush(); }
            last = now;
          }
        }
      } catch (Exception e) {
        pause = 2000;
        if (e.Message != failed) { failed = e.Message; Log("volume level not read: " + e.Message); }
      }
      Thread.Sleep(pause);
    }
  }

  private const uint WM_TIMER = 0x0113;
  private static bool volUp, volDown, volMute;
  private static Func<bool> explorerUp = IsExplorerShellRunning; // the test swaps it

  // A key another program holds is asked for again at every tick, so a busy sign-in never loses the volume for good.
  private static void SyncVolumeKeys(bool want) {
    if (want) {
      volUp = volUp || RegisterHotKey(IntPtr.Zero, VK_VOLUME_UP, 0, VK_VOLUME_UP);
      volDown = volDown || RegisterHotKey(IntPtr.Zero, VK_VOLUME_DOWN, 0, VK_VOLUME_DOWN);
      volMute = volMute || RegisterHotKey(IntPtr.Zero, VK_VOLUME_MUTE, MOD_NOREPEAT, VK_VOLUME_MUTE);
      return;
    }
    if (volUp) UnregisterHotKey(IntPtr.Zero, VK_VOLUME_UP);
    if (volDown) UnregisterHotKey(IntPtr.Zero, VK_VOLUME_DOWN);
    if (volMute) UnregisterHotKey(IntPtr.Zero, VK_VOLUME_MUTE);
    volUp = volDown = volMute = false;
  }

  private static string VolumeState() { return "up=" + volUp + " down=" + volDown + " mute=" + volMute; }

  // --volume-keys <pid>: started by the running Orbitals, so a version just installed has the volume keys at once even if
  // the guardian from sign-in is an older one, or is gone. Leaves the keys to Explorer while it's up; ends with Orbitals.
  private static void KeepVolumeKeys(int pid) {
    Process owner;
    try { owner = Process.GetProcessById(pid); } catch { return; }
    Thread report = new Thread(delegate() { ReportVolume(delegate() { return !explorerUp(); }); });
    report.IsBackground = true;
    report.Start();
    VolumeKeysLoop(delegate() { return !owner.HasExited; }, delegate() { return !explorerUp(); });
  }

  private static void VolumeKeysLoop() { VolumeKeysLoop(delegate() { return true; }, delegate() { return true; }); }

  private static void VolumeKeysLoop(Func<bool> alive, Func<bool> want) {
    try {
      SyncVolumeKeys(want());
      string state = VolumeState();
      Log("volume keys without Explorer: " + state);
      SetTimer(IntPtr.Zero, UIntPtr.Zero, 2000, IntPtr.Zero);
      MSG m;
      bool first = true;
      while (GetMessage(out m, IntPtr.Zero, 0, 0) > 0) {
        if (m.message == WM_TIMER) {
          if (!alive()) return;
          SyncVolumeKeys(want());
          string s = VolumeState();
          if (s != state) { state = s; Log("volume keys now: " + state); }
          continue;
        }
        if (m.message != WM_HOTKEY) continue;
        if (first) { first = false; Log("first volume key received"); }
        onVolumeKey(m.wParam.ToInt32());
        volumePressed = true;
      }
    } catch (Exception e) {
      Log("volume keys stopped: " + e.Message);
    }
  }

  private static void StartVolumeKeys() {
    Thread t = new Thread(VolumeKeysLoop);
    t.IsBackground = true; // never holds the guardian open
    t.SetApartmentState(ApartmentState.STA);
    t.Start();
  }
  private static void RestoreWinlogonExplorer() {
    try {
      using (RegistryKey k = Registry.CurrentUser.OpenSubKey(WINLOGON_KEY, true)) {
        if (k != null) k.DeleteValue("Shell", false);
      }
    } catch { }
  }

  private static string ReadJsonString(string json, string key) {
    if (string.IsNullOrEmpty(json)) return "";
    string pat = "\\"" + key + "\\"";
    int idx = json.IndexOf(pat, StringComparison.OrdinalIgnoreCase);
    if (idx < 0) return "";
    int colon = json.IndexOf(':', idx + pat.Length);
    if (colon < 0) return "";
    int q1 = json.IndexOf('"', colon + 1);
    if (q1 < 0) return "";
    StringBuilder sb = new StringBuilder();
    for (int i = q1 + 1; i < json.Length; i++) {
      char c = json[i];
      if (c == '\\\\' && i + 1 < json.Length) {
        char n = json[++i];
        if (n == '"' || n == '\\\\' || n == '/') sb.Append(n);
        else if (n == 'n') sb.Append('\\n');
        else if (n == 'r') sb.Append('\\r');
        else if (n == 't') sb.Append('\\t');
        else sb.Append(n);
      } else if (c == '"') {
        break;
      } else {
        sb.Append(c);
      }
    }
    return sb.ToString();
  }

  [STAThread]
  private static int Main(string[] args) {
    string cmd = (args != null && args.Length > 0) ? args[0] : "";
    if (cmd == "--self-test") {
      try { Console.WriteLine("SELF_TEST_OK"); } catch { }
      return 0;
    }
    // 0 = the Explorer desktop is up, 1 = it isn't (Orbitals asks this without spawning PowerShell)
    if (cmd == "--check-shell") {
      return IsExplorerShellRunning() ? 0 : 1;
    }
    if (cmd == "--find-window") {
      string needle = (args.Length > 1 && args[1] != null) ? args[1] : "";
      try { Console.WriteLine(FindVisibleStoreWindow(needle)); } catch { }
      return 0;
    }
    if (cmd == "--bring-to-front") {
      long h = 0;
      if (args.Length > 1) long.TryParse(args[1], out h);
      bool ok = BringWindowFront(h);
      try { Console.WriteLine(ok ? "1" : "0"); } catch { }
      return ok ? 0 : 1;
    }
    if (cmd == "--activate-app") {
      string aumid = (args.Length > 1 && args[1] != null) ? args[1] : "";
      return ActivateStoreApp(aumid);
    }

    string baseDir = AppDomain.CurrentDomain.BaseDirectory;
    string dataDir = Path.GetFullPath(Path.Combine(baseDir, ".."));
    string forceFlag = Path.Combine(dataDir, "force-desktop.flag");
    string targetFile = Path.Combine(dataDir, "shell-host-target.json");
    string pendingFlag = Path.Combine(dataDir, PENDING_RESTART_FLAG);
    string userQuitFlag = Path.Combine(dataDir, USER_QUIT_FLAG);
    string updateResult = Path.Combine(Path.Combine(dataDir, "update"), UPDATE_RESULT);
    logPath = Path.Combine(baseDir, "shell-host.log");

    // Detached safety net started by Orbitals while it quits: a few seconds later, if Windows isn't shutting down,
    // no update restart is pending and there's still no desktop, Explorer comes up (never a black screen).
    if (cmd == "--ensure-explorer") {
      Thread.Sleep(2500);
      if (IsFreshFlag(pendingFlag, 120)) return 0;
      if (!IsShuttingDown() && !IsExplorerShellRunning()) Log("safety net: Orbitals closed without the desktop, going to Windows: Explorer");
      EnsureExplorer();
      return 0;
    }

    if (cmd == "--volume-keys") {
      int owner = 0;
      if (args.Length > 1) int.TryParse(args[1], out owner);
      if (owner > 0) KeepVolumeKeys(owner);
      return 0;
    }

    // 1. Hardware Shift Safe-Mode or force-desktop.flag bypass -> instant Desktop recovery!
    if (IsShiftHeld() || File.Exists(forceFlag)) {
      try { if (File.Exists(forceFlag)) File.Delete(forceFlag); } catch { }
      RestoreWinlogonExplorer();
      StartExplorerShell();
      return 0;
    }

    // 2. Started while the desktop is already up (Windows restarting the shell after the person closed Orbitals,
    // or someone running it by hand): this isn't a sign-in, so Orbitals is NOT opened again.
    if (IsExplorerShellRunning()) return 0;
    // The person just chose to close Orbitals: go to Windows instead of reopening it.
    if (IsFreshFlag(userQuitFlag, 30)) {
      EnsureExplorer();
      return 0;
    }
    try { if (File.Exists(pendingFlag)) File.Delete(pendingFlag); } catch { } // stale, from an earlier session

    if (!File.Exists(targetFile)) {
      RestoreWinlogonExplorer();
      StartExplorerShell();
      return 0;
    }

    string json = "";
    try { json = File.ReadAllText(targetFile, Encoding.UTF8); } catch { }
    string exe = ReadJsonString(json, "exe");
    string appArgs = ReadJsonString(json, "args");
    string cwd = ReadJsonString(json, "cwd");

    if (string.IsNullOrEmpty(exe) || !File.Exists(exe)) {
      RestoreWinlogonExplorer();
      StartExplorerShell();
      return 0;
    }

    StartVolumeKeys();
    Process hub = LaunchHub(exe, appArgs, cwd);
    if (hub == null) {
      EnsureExplorer();
      return 0;
    }

    // 3. Watchdog: while Orbitals runs as the console without Explorer, watch it. When it exits, only a restart the
    // updater announced (pending-restart.flag) keeps the console: the new version is found by its exact path, or
    // started again here. Anything else (the person closed it, a crash) goes to Windows and Orbitals stays closed.
    Log("sign-in: Orbitals started as the console (pid " + hub.Id + ")");
    bool launchedHere = false; // the running copy was started by this guardian after an update, not found already open
    try {
      while (true) {
        int hubPid = hub.Id;
        DateTime since = DateTime.UtcNow;
        while (!hub.WaitForExit(2500)) {
          if (IsShuttingDown() || IsExplorerShellRunning()) return 0;
        }
        if (IsShuttingDown() || IsExplorerShellRunning()) return 0;
        // The copy started here after an update closed at once: the Orbitals the update helper started holds the single
        // instance, so that one is adopted instead of going to Windows.
        if (launchedHere && (DateTime.UtcNow - since).TotalSeconds < 15) {
          Process other = null;
          for (int i = 0; i < 20 && other == null; i++) {
            other = FindRelaunchedOrbitals(exe, hubPid);
            if (other == null) Thread.Sleep(500);
          }
          if (other != null) {
            Log("the copy started here closed at once, adopting the Orbitals already open (pid " + other.Id + ")");
            hub = other;
            launchedHere = false;
            continue;
          }
        }
        if (!TakeFlag(pendingFlag, 120)) {
          Log("Orbitals exited (pid " + hubPid + ") with no fresh pending-restart.flag");
          break;
        }
        Log("update restart announced by Orbitals (pid " + hubPid + "): waiting for the new version");

        // The update helper waits for Orbitals to close, copies the new version and only then starts it: up to 3 min
        // for that, and once data/update/result.json says the helper is done, 10s more before starting it here.
        Process next = null;
        int afterResult = -1;
        for (int i = 0; i < 360 && next == null; i++) {
          if (IsShuttingDown() || IsExplorerShellRunning()) return 0;
          next = FindRelaunchedOrbitals(exe, hubPid);
          if (next != null) break;
          if (afterResult < 0 && IsFreshFlag(updateResult, 600)) afterResult = 0;
          if (afterResult >= 0 && ++afterResult > 20) break;
          Thread.Sleep(500);
        }
        launchedHere = false;
        if (next != null) {
          Log("new version found, started by the update helper (pid " + next.Id + ")");
        } else {
          next = LaunchHub(exe, appArgs, cwd);
          launchedHere = next != null;
          Log(next != null ? "new version started here (pid " + next.Id + ")" : "could not start the new version");
        }
        if (next == null) break;
        hub = next;
      }
      Log("going to Windows: Explorer");
      EnsureExplorer();
    } catch (Exception e) {
      Log("going to Windows after an error: " + e.Message);
      EnsureExplorer();
    }
    return 0;
  }
}
`;

// C# helper for Windows 11 ProcessPowerThrottling (EcoQoS disable) + High Priority + Explorer readiness check
const QOS_PS_SCRIPT = `
param([string]$Action, [int]$TargetPid = 0)
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -TypeDefinition @"
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;

public static class MeuHubBoost {
  [StructLayout(LayoutKind.Sequential)]
  public struct PowerThrottlingState {
    public uint Version;
    public uint ControlMask;
    public uint StateMask;
  }

  [StructLayout(LayoutKind.Sequential)]
  public struct SystemPowerStatus {
    public byte ACLineStatus;
    public byte BatteryFlag;
    public byte BatteryLifePercent;
    public byte SystemStatusFlag;
    public uint BatteryLifeTime;
    public uint BatteryFullLifeTime;
  }

  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern IntPtr OpenProcess(uint access, bool inherit, int pid);

  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern bool CloseHandle(IntPtr h);

  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern bool SetProcessInformation(IntPtr hProcess, int infoClass, ref PowerThrottlingState state, uint size);

  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern bool SetPriorityClass(IntPtr hProcess, uint priorityClass);

  [DllImport("kernel32.dll")]
  public static extern bool GetSystemPowerStatus(out SystemPowerStatus sps);

  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern IntPtr FindWindow(string cls, string title);

  public static bool IsOnAc() {
    SystemPowerStatus sps;
    if (!GetSystemPowerStatus(out sps)) return true;
    return sps.ACLineStatus != 0;
  }

  public static bool IsShellRunning() {
    return FindWindow("Shell_TrayWnd", null) != IntPtr.Zero;
  }

  public static string BoostProcess(int pid, bool disableEcoQos) {
    if (pid <= 0) return "NO_PID";
    bool ac = IsOnAc();
    IntPtr h = OpenProcess(0x0200 | 0x1000, false, pid); // PROCESS_SET_INFORMATION | PROCESS_QUERY_LIMITED_INFORMATION
    if (h == IntPtr.Zero) return "OPEN_FAIL";
    try {
      bool qosOk = false;
      if (disableEcoQos && ac) {
        PowerThrottlingState st = new PowerThrottlingState { Version = 1, ControlMask = 1, StateMask = 0 };
        qosOk = SetProcessInformation(h, 4, ref st, (uint)Marshal.SizeOf(typeof(PowerThrottlingState)));
      }
      if (ac) {
        SetPriorityClass(h, 0x00008000); // ABOVE_NORMAL_PRIORITY_CLASS (safe for audio/input threads while beating background tasks)
      }
      return "OK:AC=" + (ac ? "1" : "0") + ":QOS=" + (qosOk ? "1" : "0");
    } finally {
      CloseHandle(h);
    }
  }

  public static string RestoreProcess(int pid) {
    if (pid <= 0) return "NO_PID";
    IntPtr h = OpenProcess(0x0200 | 0x1000, false, pid);
    if (h == IntPtr.Zero) return "GONE";
    try {
      PowerThrottlingState st = new PowerThrottlingState { Version = 1, ControlMask = 0, StateMask = 0 };
      SetProcessInformation(h, 4, ref st, (uint)Marshal.SizeOf(typeof(PowerThrottlingState)));
      SetPriorityClass(h, 0x00000020); // NORMAL_PRIORITY_CLASS
      return "RESTORED";
    } finally {
      CloseHandle(h);
    }
  }
}
"@

if ($Action -eq 'check-shell') {
  Write-Output $(if ([MeuHubBoost]::IsShellRunning()) { 'RUNNING' } else { 'STOPPED' })
} elseif ($Action -eq 'boost') {
  Write-Output ([MeuHubBoost]::BoostProcess($TargetPid, ($env:MH_DISABLE_ECOQOS -eq '1')))
} elseif ($Action -eq 'restore') {
  Write-Output ([MeuHubBoost]::RestoreProcess($TargetPid))
}
`;

function findCscExe() {
  const winDir = process.env.WINDIR || process.env.SystemRoot || 'C:\\Windows';
  const candidates = [
    path.join(winDir, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'),
    path.join(winDir, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe')
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return '';
}

function findPsExe() {
  const winDir = process.env.WINDIR || process.env.SystemRoot || 'C:\\Windows';
  const ps = path.join(winDir, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  return fs.existsSync(ps) ? ps : 'powershell.exe';
}

// Store apps (Armoury Crate SE on the ROG Ally) open through IApplicationActivationManager: `start shell:AppsFolder\…`
// goes through Explorer, so in console boot (no Explorer) it was accepted and silently dropped (ROG Ally, 10/12/2026).
// The AUMID comes in an environment variable, never inside the script text. Prints "PID <n>" or "ERR <hresult> <msg>".
const STORE_ACTIVATE_PS = [
  "$ErrorActionPreference='Stop'",
  "$src=@'",
  'using System; using System.Runtime.InteropServices;',
  '[ComImport, Guid("2e941141-7f97-4756-ba1d-9decde894a3d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]',
  'public interface IAppActMgr { int ActivateApplication([MarshalAs(UnmanagedType.LPWStr)] string id, [MarshalAs(UnmanagedType.LPWStr)] string args, int opts, out uint pid);',
  ' int ActivateForFile(IntPtr a, IntPtr b, IntPtr c, out uint pid); int ActivateForProtocol(IntPtr a, IntPtr b, out uint pid); }',
  '[ComImport, Guid("45BA127D-10A8-46EA-8AB7-56EA9078943C")] public class AppActMgr {}',
  'public static class OrbStoreAct { public static uint Go(string id) { uint pid; var m = (IAppActMgr)new AppActMgr(); int hr = m.ActivateApplication(id, null, 2, out pid); if (hr != 0) Marshal.ThrowExceptionForHR(hr); return pid; } }',
  "'@",
  'try { Add-Type -TypeDefinition $src -Language CSharp; $p=[OrbStoreAct]::Go($env:ORB_AUMID); Write-Output "PID $p" }',
  "catch { $e=$_.Exception; while ($e.InnerException) { $e=$e.InnerException }; Write-Output ('ERR 0x{0:X8} {1}' -f $e.HResult, $e.Message) }"
].join('\n');

function execAsync(file, args, opts = {}) {
  return new Promise(resolve => {
    execFile(file, args, { windowsHide: true, timeout: opts.timeout || 8000, env: opts.env || process.env }, (err, stdout, stderr) => {
      resolve({
        ok: !err,
        killed: !!(err && err.killed),
        signal: (err && err.signal) || '',
        code: err && typeof err.code === 'number' ? err.code : (err ? 1 : 0),
        stdout: String(stdout || '').trim(),
        stderr: String(stderr || '').trim(),
        error: err ? err.message : ''
      });
    });
  });
}

// The guardian is rebuilt when it's missing or its source changed (an older Orbitals compiled it). It compiles to a
// side file first and then swaps: the running guardian (it IS the Windows shell in Console Boot) can be renamed but
// not overwritten, and a failed build never leaves a half-written exe or a .cs that claims to be current.
function shellHostPaths(binDir) {
  return {
    csPath: path.join(binDir, 'MeuHubShellHost.cs'),
    exePath: path.join(binDir, 'MeuHubShellHost.exe'),
    newCs: path.join(binDir, 'MeuHubShellHost.new.cs'),
    newExe: path.join(binDir, 'MeuHubShellHost.new.exe')
  };
}

function shellHostIsCurrent(p) {
  const prevSrc = fs.existsSync(p.csPath) ? fs.readFileSync(p.csPath, 'utf8').replace(/^﻿/, '') : '';
  return fs.existsSync(p.exePath) && prevSrc === SHELL_HOST_CS;
}

function prepareShellHostBuild(binDir) {
  const csc = findCscExe();
  if (!csc) throw new Error('Compilador nativo .NET (csc.exe) não encontrado no Windows.');
  fs.mkdirSync(binDir, { recursive: true });
  const p = shellHostPaths(binDir);
  if (shellHostIsCurrent(p)) return { p, csc: '', args: [] };
  fs.writeFileSync(p.newCs, '﻿' + SHELL_HOST_CS, 'utf8');
  try { fs.rmSync(p.newExe, { force: true }); } catch { /* ignore */ }
  return { p, csc, args: ['/nologo', '/target:winexe', '/optimize+', `/out:${p.newExe}`, p.newCs] };
}

function swapShellHost(p) {
  if (!fs.existsSync(p.newExe)) throw new Error('Falha ao gerar o guardião MeuHubShellHost.exe.');
  let kept = '';
  if (fs.existsSync(p.exePath)) {
    const old = p.exePath + '.old';
    try { fs.rmSync(old, { force: true }); } catch { /* an older guardian may still be running */ }
    kept = fs.existsSync(old) ? `${old}-${Date.now()}` : old;
    fs.renameSync(p.exePath, kept);
  }
  // [FORK] o Shell do Windows aponta para este exe: se o novo não entrar, o antigo volta, senão o próximo login abre sem nada
  try { fs.renameSync(p.newExe, p.exePath); } catch (e) {
    if (kept) fs.renameSync(kept, p.exePath);
    throw e;
  }
  fs.renameSync(p.newCs, p.csPath);
  return p.exePath;
}

function compileShellHostExe(binDir) {
  const b = prepareShellHostBuild(binDir);
  if (!b.csc) return b.p.exePath;
  execFileSync(b.csc, b.args, { windowsHide: true, timeout: 30000 });
  return swapShellHost(b.p);
}

// Same as compileShellHostExe, off the main process (start-up never waits on csc).
async function compileShellHostExeAsync(binDir) {
  const b = prepareShellHostBuild(binDir);
  if (!b.csc) return b.p.exePath;
  const r = await execAsync(b.csc, b.args, { timeout: 30000 });
  if (!r.ok) throw new Error('Falha ao compilar o guardião: ' + String(r.stdout || r.stderr || r.error).slice(0, 400));
  return swapShellHost(b.p);
}

function createDefaultRegistryAdapter() {
  const regExe = path.join(process.env.WINDIR || 'C:\\Windows', 'System32', 'reg.exe');
  const parseShell = out => { const m = /\bShell\s+REG_SZ\s+(.+)$/im.exec(String(out || '')); return m ? m[1].trim() : ''; };
  return {
    getShellValue() {
      try {
        return parseShell(execFileSync(regExe, ['query', WINLOGON_SUBKEY, '/v', 'Shell'], { windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
      } catch {
        return '';
      }
    },
    // [perf] same query without holding the main process (the sync one froze it 140-490 ms per call at start-up)
    async getShellValueAsync() {
      const r = await execAsync(regExe, ['query', WINLOGON_SUBKEY, '/v', 'Shell'], { timeout: 5000 });
      return r.ok ? parseShell(r.stdout) : '';
    },
    setShellValue(val) {
      execFileSync(regExe, ['add', WINLOGON_SUBKEY, '/v', 'Shell', '/t', 'REG_SZ', '/d', String(val), '/f'], { windowsHide: true });
    },
    clearShellValue() {
      try {
        execFileSync(regExe, ['delete', WINLOGON_SUBKEY, '/v', 'Shell', '/f'], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
      } catch { /* already absent */ }
    }
  };
}

function createDefaultPowerAdapter() {
  const pcfg = path.join(process.env.WINDIR || 'C:\\Windows', 'System32', 'powercfg.exe');
  return {
    async getActiveScheme() {
      const r = await execAsync(pcfg, ['/getactivescheme']);
      const m = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(r.stdout);
      const nameM = /\(([^)]+)\)\s*$/.exec(r.stdout);
      return m ? { guid: m[1].toLowerCase(), name: nameM ? nameM[1].trim() : '' } : null;
    },
    async listSchemes() {
      const r = await execAsync(pcfg, ['/list']);
      const list = [];
      for (const line of r.stdout.split(/\r?\n/)) {
        const m = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\s+\(([^)]+)\)(\s*\*)?/i.exec(line);
        if (m) list.push({ guid: m[1].toLowerCase(), name: m[2].trim(), active: !!m[3] });
      }
      return list;
    },
    async setActiveScheme(guid) {
      if (!/^[0-9a-f-]{36}$/i.test(String(guid || ''))) return false;
      const r = await execAsync(pcfg, ['/setactive', guid]);
      return r.ok;
    }
  };
}

function createConsoleBootManager(options = {}) {
  const {
    dataDir,
    appRoot = '',
    execPath = process.execPath,
    // electron-builder portable: execPath is the copy unpacked in %TEMP%<id>, deleted when the app closes;
    // the exe the person actually runs is PORTABLE_EXECUTABLE_FILE. The shell host must start that one.
    portableExePath = '',
    appVersion = '',
    isPackaged = false,
    platform = process.platform,
    argv = process.argv,
    startupAppsDelayMs = 3000, // [FORK] testes usam 0
    getRepackConfig = () => null,
    onStateChanged = () => {},
    onStoreAppSettled = () => {},
    onVolume = () => {}, // { level, muted } depois de cada mudança, só sem o Explorer: quem recebe desenha a barra
    onStoreAppStep = () => {}, // o Armoury Crate subiu ou caiu: o M1/M2 do Ally vai de novo ao controle
    log = () => {}
  } = options;

  const cfgPath = path.join(dataDir, 'console-boot.json');
  const binDir = path.join(dataDir, 'bin');
  const targetJsonPath = path.join(dataDir, 'shell-host-target.json');
  const qosScriptPath = path.join(binDir, 'meuhub-qos.ps1');

  const regAdapter = options.registryAdapter || createDefaultRegistryAdapter();
  const powerAdapter = options.powerAdapter || createDefaultPowerAdapter();
  const compiler = options.compilerAdapter || (() => compileShellHostExe(binDir));
  const compilerAsync = options.compilerAdapter ? (async () => options.compilerAdapter()) : (() => compileShellHostExeAsync(binDir));
  const execFileFn = options.execFileFn || execFile;
  const spawnFn = options.spawnFn || spawn;
  const runExec = (file, args, opts = {}) => new Promise(resolve => {
    execFileFn(file, args, { windowsHide: true, timeout: opts.timeout || 8000, env: opts.env || process.env }, (err, stdout, stderr) => {
      resolve({
        ok: !err,
        killed: !!(err && err.killed),
        signal: (err && err.signal) || '',
        code: err && typeof err.code === 'number' ? err.code : (err ? 1 : 0),
        stdout: String(stdout || '').trim(),
        stderr: String(stderr || '').trim(),
        error: err ? err.message : ''
      });
    });
  });
  // Volume sem o Explorer: a versão que está aberta liga o próprio vigia, em vez de depender do guardião do login, que
  // depois de uma atualização ainda é o da versão antiga. Se o vigia cair, sobe de novo.
  const keeperTimer = options.keeperTimer || ((fn, ms) => { const t = setTimeout(fn, ms); if (t.unref) t.unref(); return t; });
  let keeperFails = 0;
  async function startVolumeKeeper() {
    const again = () => keeperTimer(() => startVolumeKeeper().catch(e => logc('volume keeper failed:', e.message)), Math.min(60000, 5000 * 2 ** keeperFails++));
    let c;
    try {
      const exe = await ensureShellHostReady();
      // um guardião antigo não conhece --volume-keys e abriria outro Orbitals: só o desta versão serve
      if (!exe || !shellHostIsCurrent(shellHostPaths(binDir))) { logc('volume keeper waiting for the new guardian'); again(); return; }
      c = spawnFn(exe, ['--volume-keys', String(process.pid)], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
    } catch (e) { logc('volume keeper did not start:', e.message); again(); return; } // antivírus segurando o exe recém-compilado
    if (c.stdout) {
      let buf = '';
      c.stdout.setEncoding('utf8');
      c.stdout.on('error', e => logc('volume level failed:', e.message));
      c.stdout.on('data', txt => {
        const lines = (buf + txt).split(/\r?\n/);
        buf = lines.pop().slice(-40);
        for (const l of lines) {
          const m = /^volume (\d{1,3}) ([01])$/.exec(l);
          if (m) { try { onVolume({ level: Math.min(100, Number(m[1])), muted: m[2] === '1' }); } catch (e) { logc('volume bar failed:', e.message); } }
        }
      });
    }
    let over = false;
    const end = why => { if (over) return; over = true; logc('volume keeper ended:', why); again(); };
    c.on('error', e => end(e.message));
    c.on('exit', code => end(`code ${code}`));
    c.unref();
    logc('volume keeper started');
  }
  let shellHostEnsureFlight = null;
  async function ensureShellHostReady() {
    if (platform !== 'win32') return '';
    const p = shellHostPaths(binDir);
    if (!options.compilerAdapter && shellHostIsCurrent(p)) return p.exePath;
    if (options.compilerAdapter) {
      try {
        const exe = await compilerAsync();
        return exe && fs.existsSync(exe) ? exe : '';
      } catch { return ''; }
    }
    if (!shellHostEnsureFlight) {
      shellHostEnsureFlight = compilerAsync()
        .catch(e => { logc('shell host compile for window helper failed:', e.message); return ''; })
        .finally(() => { shellHostEnsureFlight = null; });
    }
    const exe = await shellHostEnsureFlight;
    return exe && fs.existsSync(exe) ? exe : (fs.existsSync(p.exePath) ? p.exePath : '');
  }
  const pendingRestartPath = path.join(dataDir, 'pending-restart.flag');
  let updaterRestart = false; // the updater is closing Orbitals to start the new version: no Explorer, the guardian relaunches
  let desktopEnsured = false; // ensureDesktopBeforeQuit already saw (or brought up) the desktop
  let detachedNetRan = false;

  let cfg = { ...DEFAULT_CONFIG };
  let activeBoost = {
    gameRunning: false,
    gameId: '',
    pids: new Set(),
    savedPowerGuid: '',
    appliedPowerGuid: '',
    qbtPausedByUs: false,
    lastBoostSummary: ''
  };
  let desktopRestoredOnce = false;

  const logc = (...a) => { try { log('[console-boot]', ...a); } catch { /* ignore */ } };

  function loadConfig() {
    try {
      if (fs.existsSync(cfgPath)) {
        const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
        cfg = {
          ...DEFAULT_CONFIG,
          ...raw,
          autoHideCursorMs: Math.max(400, Math.min(10000, Number(raw.autoHideCursorMs) || 1500)),
          storeAppBootDelaySec: Math.max(0, Math.min(300, raw.storeAppBootDelaySec != null && raw.storeAppBootDelaySec !== '' && Number.isFinite(Number(raw.storeAppBootDelaySec)) ? Number(raw.storeAppBootDelaySec) : 30)),
          customStartupApps: Array.isArray(raw.customStartupApps) ? raw.customStartupApps.map(normalizeApp).filter(Boolean) : []
        };
      }
    } catch (e) {
      logc('config read failed:', e.message);
    }
    syncShellStateFromRegistry(); // [perf] not awaited: start-up never waits on the registry
    return cfg;
  }

  function normalizeApp(item) {
    if (!item || typeof item !== 'object') return null;
    const p = String(item.path || '').trim().replace(/^"(.*)"$/, '$1');
    // app da Microsoft Store (Armoury Crate do Ally): sem .exe, abre por shell:AppsFolder\<AUMID>
    const aumid = /^[\w.-]+_[a-z0-9]+![\w.-]+$/i.test(String(item.aumid || '')) ? String(item.aumid) : '';
    if (!p && !aumid) return null;
    const extra = {};
    if (aumid) {
      extra.aumid = aumid;
      extra.procName = String(item.procName || '').replace(/[^\w.-]/g, '').slice(0, 80);
    }
    if (item.autoKey) extra.autoKey = String(item.autoKey).replace(/[^\w-]/g, '').slice(0, 40);
    return {
      ...extra,
      id: String(item.id || `app_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`),
      name: String(item.name || (p ? path.basename(p, path.extname(p)) : 'App')).trim().slice(0, 80),
      path: p,
      args: String(item.args || '').trim().slice(0, 400),
      startMinimized: item.startMinimized !== false,
      enabled: item.enabled !== false
    };
  }

  function persistConfig() {
    try {
      fs.mkdirSync(path.dirname(cfgPath), { recursive: true });
      fs.writeFileSync(cfgPath + '.tmp', JSON.stringify(cfg, null, 2), 'utf8');
      fs.renameSync(cfgPath + '.tmp', cfgPath);
    } catch (e) {
      logc('config save failed:', e.message);
    }
  }

  function buildExpectedShellCommand(hostExePath) {
    return `"${hostExePath}" shell`;
  }

  // PORTABLE_EXECUTABLE_FILE comes from the environment (another portable app may pass its own down): only an
  // absolute .exe that exists is taken; otherwise the running exe stands.
  const portableOk = !!portableExePath && path.isAbsolute(portableExePath) && /\.exe$/i.test(portableExePath)
    && (() => { try { return fs.statSync(portableExePath).isFile(); } catch { return false; } })();
  const launchExe = isPackaged && portableOk ? portableExePath : execPath;

  function writeShellTargetManifest() {
    const resolvedRoot = appRoot || path.resolve(__dirname, '..', '..');
    const payload = {
      exe: launchExe,
      args: isPackaged ? '' : `"${resolvedRoot}"`,
      cwd: isPackaged ? path.dirname(launchExe) : resolvedRoot,
      version: String(appVersion || ''),
      updatedAt: Date.now()
    };
    fs.mkdirSync(path.dirname(targetJsonPath), { recursive: true });
    fs.writeFileSync(targetJsonPath, JSON.stringify(payload, null, 2), 'utf8');
    return payload;
  }

  // O boot é sempre da versão mais nova instalada (dono, 21/12/2026): uma cópia mais velha aberta à mão não toma o
  // alvo de outra mais nova que ainda existe. O mesmo exe sempre grava (voltar de versão na mesma pasta é escolha).
  function newerTargetElsewhere() {
    let cur;
    try { cur = JSON.parse(fs.readFileSync(targetJsonPath, 'utf8')); } catch { return ''; } // sem alvo ainda, ou ilegível: grava
    if (!cur || !cur.exe || !cur.version || !appVersion) return '';
    if (path.resolve(cur.exe).toLowerCase() === path.resolve(launchExe).toLowerCase() || !fs.existsSync(cur.exe)) return '';
    return require('./auto-updater').compareSemver(cur.version, appVersion) > 0 ? cur.version : '';
  }

  // [perf] The registry is read off the main process, one query at a time, and reused for a few seconds: the screen
  // asks for the state several times while it opens. Until the first answer, the saved setting stands.
  const SHELL_TTL_MS = 5000;
  let shellRead = null; // { at, registered } of the last answer
  let shellFlight = null;
  function readShellValue() {
    if (typeof regAdapter.getShellValueAsync === 'function') return regAdapter.getShellValueAsync();
    try { return Promise.resolve(regAdapter.getShellValue()); } catch (e) { return Promise.reject(e); }
  }
  function syncShellStateFromRegistry() {
    if (platform !== 'win32') return Promise.resolve();
    if (shellRead && Date.now() - shellRead.at < SHELL_TTL_MS) return Promise.resolve();
    if (shellFlight) return shellFlight;
    shellFlight = readShellValue()
      .then(cur => {
        const registered = /MeuHubShellHost\.exe"\s+shell/i.test(String(cur || ''));
        shellRead = { at: Date.now(), registered };
        if (cfg.shellBootEnabled !== registered) cfg.shellBootEnabled = registered;
      })
      .catch(e => logc('registry read failed:', e && e.message))
      .finally(() => { shellFlight = null; });
    return shellFlight;
  }

  function ensureQosScript() {
    if (platform !== 'win32') return '';
    try {
      fs.mkdirSync(binDir, { recursive: true });
      const cur = fs.existsSync(qosScriptPath) ? fs.readFileSync(qosScriptPath, 'utf8') : '';
      if (cur !== '\ufeff' + QOS_PS_SCRIPT) {
        fs.writeFileSync(qosScriptPath, '\ufeff' + QOS_PS_SCRIPT, 'utf8');
      }
      return qosScriptPath;
    } catch {
      return '';
    }
  }

  async function isExplorerShellRunning() {
    if (options.explorerAdapter && options.explorerAdapter.isShellRunning) {
      return !!(await options.explorerAdapter.isShellRunning());
    }
    if (platform !== 'win32') return true;
    // Fast native check (~25ms) without spawning PowerShell / C# Add-Type during startup
    const tList = path.join(process.env.WINDIR || 'C:\\Windows', 'System32', 'tasklist.exe');
    const r = await execAsync(tList, ['/FI', 'IMAGENAME eq explorer.exe', '/NH'], { timeout: 2500 });
    return /explorer\.exe/i.test(r.stdout);
  }

  // O portátil virou app instalado: o registro ainda chama o guardião do data\ antigo. Passa para o deste app.
  // Boot console desligado fica desligado.
  async function adoptShellBoot() {
    if (platform !== 'win32') return false;
    const cur = String(await readShellValue() || '');
    if (!/MeuHubShellHost\.exe"\s+shell/i.test(cur)) return false;
    const hostExe = await ensureShellHostReady();
    if (!hostExe) throw new Error('guardião do boot não compilado');
    writeShellTargetManifest();
    const cmd = buildExpectedShellCommand(hostExe);
    if (cur.toLowerCase() === cmd.toLowerCase()) return false;
    regAdapter.setShellValue(cmd);
    shellRead = { at: Date.now(), registered: true };
    cfg.shellBootEnabled = true;
    persistConfig();
    logc('Console Shell Boot moved to this app:', cmd);
    return true;
  }

  async function setShellBootEnabled(enabled) {
    if (platform !== 'win32') throw new Error('O Modo Console no Boot está disponível apenas no Windows.');
    if (enabled) {
      const hostExe = compiler();
      writeShellTargetManifest();
      const cmd = buildExpectedShellCommand(hostExe);
      regAdapter.setShellValue(cmd);
      shellRead = { at: Date.now(), registered: true };
      cfg.shellBootEnabled = true;
      persistConfig();
      logc('Console Shell Boot ENABLED:', cmd);
    } else {
      regAdapter.clearShellValue();
      shellRead = { at: Date.now(), registered: false };
      cfg.shellBootEnabled = false;
      persistConfig();
      logc('Console Shell Boot DISABLED (Explorer restored for next login)');
    }
    const st = await getState();
    onStateChanged(st);
    return st;
  }

  async function updateConfig(patch = {}) {
    if (typeof patch.shellBootEnabled === 'boolean' && patch.shellBootEnabled !== cfg.shellBootEnabled) {
      await setShellBootEnabled(patch.shellBootEnabled);
    }
    for (const k of [
      'restoreStartupAppsOnDesktop',
      'gameBoostEnabled',
      'highPerfPowerPlan',
      'disableEcoQos',
      'ensureGamingServices',
      'pauseQbtOnGame',
      'autoHideCursor'
    ]) {
      if (typeof patch[k] === 'boolean') cfg[k] = patch[k];
    }
    if (patch.autoHideCursorMs != null) {
      cfg.autoHideCursorMs = Math.max(400, Math.min(10000, Number(patch.autoHideCursorMs) || 1500));
    }
    if (Array.isArray(patch.customStartupApps)) {
      cfg.customStartupApps = patch.customStartupApps.map(normalizeApp).filter(Boolean);
    }
    // Keep target manifest fresh whenever Console Boot is active
    if (cfg.shellBootEnabled && platform === 'win32') {
      try { writeShellTargetManifest(); } catch { /* ignore */ }
    }
    persistConfig();
    const st = await getState();
    onStateChanged(st);
    return st;
  }

  function addCustomStartupApp(item) {
    const norm = normalizeApp(item);
    if (!norm) throw new Error('Selecione um executável válido.');
    const existingIdx = norm.path ? cfg.customStartupApps.findIndex(a => a.path && a.path.toLowerCase() === norm.path.toLowerCase()) : -1;
    if (existingIdx >= 0) {
      cfg.customStartupApps[existingIdx] = { ...cfg.customStartupApps[existingIdx], ...norm, id: cfg.customStartupApps[existingIdx].id };
    } else {
      cfg.customStartupApps.push(norm);
    }
    persistConfig();
    return cfg.customStartupApps;
  }

  function removeCustomStartupApp(id) {
    cfg.customStartupApps = cfg.customStartupApps.filter(a => a.id !== id);
    persistConfig();
    return cfg.customStartupApps;
  }

  async function getRunningProcessNames() {
    if (options.processLister) return new Set(await options.processLister());
    if (platform !== 'win32') return new Set();
    const tList = path.join(process.env.WINDIR || 'C:\\Windows', 'System32', 'tasklist.exe');
    const r = await runExec(tList, ['/FO', 'CSV', '/NH']);
    const set = new Set();
    for (const line of r.stdout.split(/\r?\n/)) {
      const m = /^"([^"]+)"/.exec(line.trim());
      if (m) set.add(path.basename(m[1], path.extname(m[1])).toLowerCase());
    }
    return set;
  }

  // Compara exatamente o nome do executável (sem sufixo .exe, sem casar prefixos como *.UserSessionHelper ou *.Service).
  function hasExactProc(runningSet, procName) {
    if (!runningSet || !procName) return false;
    const target = String(procName).trim().replace(/\.exe$/i, '').toLowerCase();
    return !!target && runningSet.has(target);
  }

  // EnumWindows nativo via MeuHubShellHost.exe --find-window (fallback PowerShell se csc.exe não existir):
  // encontra janelas visíveis de apps UWP tanto sem Explorer (Windows.UI.Core.CoreWindow) quanto com Explorer
  // (ApplicationFrameWindow), evitando a limitação de Get-Process ApplicationFrameHost.MainWindowTitle.
  async function findVisibleStoreWindow(titleNeedle) {
    const needle = String(titleNeedle || '').trim();
    if (!needle) return 0;
    if (options.storeWindowFinder) {
      const found = await options.storeWindowFinder(needle);
      return Number(found) > 0 ? Number(found) : 0;
    }
    if (options.storeWindowChecker) {
      const hit = await options.storeWindowChecker({ name: needle });
      return hit ? (typeof hit === 'number' ? hit : 1) : 0;
    }
    if (platform !== 'win32') return 0;
    const hostExe = await ensureShellHostReady();
    if (hostExe) {
      const r = await runExec(hostExe, ['--find-window', needle], { timeout: 3000 });
      const m = /^\d+$/.exec(r.stdout);
      if (m) return Number(m[0]);
    }
    const ps = findPsExe();
    const script = [
      "$ErrorActionPreference='SilentlyContinue'",
      "$src=@'",
      'using System; using System.Runtime.InteropServices; using System.Text;',
      'public static class OrbWinFind {',
      '  delegate bool EnumProc(IntPtr h, IntPtr l);',
      '  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc p, IntPtr l);',
      '  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);',
      '  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);',
      '  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);',
      '  public static long Find(string needle) {',
      '    long res = 0;',
      '    EnumWindows((h, l) => {',
      '      if (!IsWindowVisible(h)) return true;',
      '      var c = new StringBuilder(128); if (GetClassName(h, c, c.Capacity) <= 0) return true;',
      '      string cs = c.ToString();',
      '      if (!string.Equals(cs, "Windows.UI.Core.CoreWindow", StringComparison.OrdinalIgnoreCase) && !string.Equals(cs, "ApplicationFrameWindow", StringComparison.OrdinalIgnoreCase)) return true;',
      '      var t = new StringBuilder(512); if (GetWindowText(h, t, t.Capacity) <= 0) return true;',
      '      if (t.ToString().IndexOf(needle, StringComparison.OrdinalIgnoreCase) >= 0) { res = h.ToInt64(); return false; }',
      '      return true;',
      '    }, IntPtr.Zero);',
      '    return res;',
      '  }',
      '}',
      "'@",
      'Add-Type -TypeDefinition $src -Language CSharp',
      'Write-Output ([OrbWinFind]::Find($env:ORB_WIN_TITLE))'
    ].join('\n');
    const r = await runExec(ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], {
      timeout: 5000,
      env: { ...process.env, ORB_WIN_TITLE: needle }
    });
    const m = /^\d+$/.exec(r.stdout);
    return m ? Number(m[0]) : 0;
  }

  async function bringToFront(hwnd) {
    const h = Number(hwnd) || 0;
    if (h <= 0) return false;
    if (typeof options.releaseWindowFocus === 'function') {
      try { options.releaseWindowFocus(); } catch (e) { logc('releaseWindowFocus error:', e.message); }
    }
    if (options.windowFronter) return !!(await options.windowFronter(h));
    if (platform !== 'win32') return false;
    const hostExe = await ensureShellHostReady();
    if (hostExe) {
      const r = await runExec(hostExe, ['--bring-to-front', String(h)], { timeout: 3000 });
      return r.stdout === '1' || r.ok;
    }
    const ps = findPsExe();
    const script = [
      "$ErrorActionPreference='SilentlyContinue'",
      "$src=@'",
      'using System; using System.Runtime.InteropServices;',
      'public static class OrbWinFront {',
      '  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);',
      '  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);',
      '  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);',
      '  public static bool Go(long v) { IntPtr h = new IntPtr(v); ShowWindow(h, 9); ShowWindow(h, 5); BringWindowToTop(h); return SetForegroundWindow(h); }',
      '}',
      "'@",
      'Add-Type -TypeDefinition $src -Language CSharp',
      'Write-Output $(if ([OrbWinFront]::Go([long]$env:ORB_HWND)) { "1" } else { "0" })'
    ].join('\n');
    const r = await runExec(ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], {
      timeout: 5000,
      env: { ...process.env, ORB_HWND: String(h) }
    });
    return r.stdout === '1';
  }

  function suppressFocus(ms) {
    if (typeof options.suppressFocusReclaim === 'function') {
      try { options.suppressFocusReclaim(ms); } catch (e) { logc('suppressFocusReclaim error:', e.message); }
    }
  }

  // Dispara IApplicationActivationManager.ActivateApplication (opção 0x2 = AO_NOERRORUI) sem bloquear nem matar
  // por timeout: sem Explorer, o processo sobe em 2-4 s mas a chamada só retorna quando a janela fica pronta (~27 s).
  // NUNCA usar detached: true aqui: no Windows (DETACHED_PROCESS), powershell.exe sai em ~350 ms com código 0 sem rodar.
  // Prefere MeuHubShellHost.exe --activate-app (nativo, sem overhead de PowerShell) e cai para PowerShell se não existir.
  // outcome: { err } quando a ativação devolve ERR 0x..., { pid } quando devolve PID, {} quando sai sem resposta.
  function fireStoreActivation(aumid, label = '') {
    const tag = label || aumid;
    let settle = () => {};
    const outcome = new Promise(r => { settle = v => { settle = () => {}; r(v); }; });
    if (options.storeActivator) {
      Promise.resolve()
        .then(() => options.storeActivator(aumid))
        .then(res => {
          if (res && res.ok === false) logc('store app activation failed:', tag, res.error || '');
          else if (res && res.pid) logc('store app activation returned:', tag, 'pid', res.pid);
          const m = /0x[0-9a-f]{8}/i.exec(String((res && res.error) || ''));
          settle(res && res.ok === false ? { err: m ? m[0] : 'error' } : { pid: res && res.pid });
        })
        .catch(e => { logc('store app activation failed:', tag, e.message); settle({ err: 'error' }); });
      return { fired: true, outcome };
    }
    const hostPaths = shellHostPaths(binDir);
    const useGuardian = !options.forcePsActivator && platform === 'win32' && shellHostIsCurrent(hostPaths);
    const cmdFile = useGuardian ? hostPaths.exePath : findPsExe();
    const cmdArgs = useGuardian
      ? ['--activate-app', aumid]
      : ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', STORE_ACTIVATE_PS];
    const child = spawnFn(
      cmdFile,
      cmdArgs,
      { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, env: { ...process.env, ORB_AUMID: aumid } }
    );
    let outBuf = '';
    let errBuf = '';
    let loggedErr = false;
    let gotOutput = false;
    const logDiag = (reason, extra = {}) => {
      if (loggedErr) return;
      loggedErr = true;
      isExplorerShellRunning().catch(() => false).then(exp => {
        const diag = [
          reason || '',
          `code=${extra.code != null ? extra.code : ''}`,
          `explorer=${exp ? 'yes' : 'no'}`,
          extra.killed ? 'killed=yes' : '',
          extra.signal ? `signal=${extra.signal}` : '',
          errBuf.trim() ? `stderr=${errBuf.trim().slice(0, 240)}` : ''
        ].filter(Boolean).join(' | ');
        logc('store app activation failed:', `${tag} | ${diag}`);
      });
    };
    if (child && child.stdout && typeof child.stdout.on === 'function') {
      child.stdout.on('data', chunk => {
        outBuf += String(chunk || '');
        const lines = outBuf.split(/\r?\n/);
        outBuf = lines.pop() || '';
        for (const raw of lines) {
          const line = raw.trim();
          if (/^ERR\s+0x/i.test(line)) { gotOutput = true; logDiag(line, { code: 0, killed: false }); settle({ err: line.split(/\s+/)[1] }); }
          else if (/^PID\s+\d+/i.test(line)) { gotOutput = true; logc('store app activation returned:', tag, line); settle({ pid: Number(line.split(/\s+/)[1]) }); }
        }
      });
      if (typeof child.stdout.unref === 'function') child.stdout.unref();
    }
    if (child && child.stderr && typeof child.stderr.on === 'function') {
      child.stderr.on('data', chunk => {
        if (errBuf.length < 600) errBuf += String(chunk || '');
      });
      if (typeof child.stderr.unref === 'function') child.stderr.unref();
    }
    if (child && typeof child.on === 'function') {
      child.on('error', e => { logDiag(e.message, { killed: false, code: e.code || 1 }); settle({ err: 'error' }); });
      child.on('exit', (code, signal) => {
        const tail = outBuf.trim();
        if (/^ERR\s+0x/i.test(tail)) { gotOutput = true; logDiag(tail, { code, signal, killed: !!child.killed }); settle({ err: tail.split(/\s+/)[1] }); }
        else if (/^PID\s+\d+/i.test(tail)) { gotOutput = true; logc('store app activation returned:', tag, tail); settle({ pid: Number(tail.split(/\s+/)[1]) }); }
        else if (code || signal || errBuf.trim()) { logDiag('', { code, signal, killed: !!child.killed }); }
        else if (!gotOutput) {
          logDiag(useGuardian ? 'guardian exited without output' : 'powershell exited without output', { code: code == null ? 0 : code, signal, killed: !!child.killed });
        }
      });
    }
    if (child && typeof child.on === 'function') child.on('close', () => settle({})); // close: depois do último stdout
    if (child && typeof child.unref === 'function') child.unref();
    return { fired: true, child, outcome };
  }

  async function activateStoreOnce(item) {
    if (options.storeActivator) return options.storeActivator(item.aumid);
    const explorerRunning = await isExplorerShellRunning().catch(() => false);
    const ps = findPsExe();
    const r = await runExec(ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', STORE_ACTIVATE_PS],
      { timeout: 15000, env: { ...process.env, ORB_AUMID: item.aumid } });
    const out = (r.stdout.split(/\r?\n/).find(l => /^(PID|ERR) /.test(l)) || '').trim();
    if (/^PID \d+/.test(out)) return { ok: true, pid: Number(out.slice(4)) };
    const diag = [
      out || '',
      `explorer=${explorerRunning ? 'yes' : 'no'}`,
      `killed=${r.killed ? 'yes' : 'no'}`,
      `code=${r.code}`,
      r.signal ? `signal=${r.signal}` : '',
      r.stderr ? `stderr=${r.stderr.slice(0, 240)}` : '',
      !out && r.stdout ? `stdout=${r.stdout.slice(0, 240)}` : ''
    ].filter(Boolean).join(' | ');
    return { ok: false, killed: !!r.killed, explorerRunning, error: diag || r.error || 'sem resposta do PowerShell' };
  }

  // Ativação com vigia (dono, 14/12/2026; revisto em 20/12/2026). Cada tentativa espera a janela (45 s, 60 s e
  // 60 s). Sem Explorer o Armoury Crate pode subir sem nunca mostrar janela (COM devolve 0x80040900 ou 0x8027025A),
  // mas o processo rodando já faz o M1/M2 funcionarem: processo de pé conta como sucesso, em segundo plano, e nunca
  // é encerrado. Só reativa quando não há processo; depois de 3 tentativas, ativa uma última vez, solta, e registra.
  const STORE_HANG_CODES = /^0x(80040900|8027025a)$/i;
  async function activateStoreApp(item, {
    pollIntervalMs = 1000,
    attemptWaitsMs = [45000, 60000, 60000],
    focusHoldAfterMs = 5000,
    confirmMs = 15000,
    now = () => Date.now(),
    sleep = ms => new Promise(r => setTimeout(r, ms))
  } = {}) {
    const t0 = now();
    const titleNeedle = String((item && (item.name || item.procName)) || '').trim();
    const total = attemptWaitsMs.length;
    const procRunning = async () => (item.procName ? hasExactProc(await getRunningProcessNames().catch(() => new Set()), item.procName) : false);
    let lastProc = false;

    for (let attempt = 0; attempt < total; attempt++) {
      const waitMs = attemptWaitsMs[attempt];
      const tA = now();
      let outcome = null;
      if (attempt === 0 && await procRunning()) {
        logc('store app process already present, waiting for visible window:', item.name);
      } else {
        const fired = fireStoreActivation(item.aumid, item.name);
        if (fired && fired.outcome) fired.outcome.then(o => { outcome = o; });
      }
      let procSeen = false;
      let hungErr = '';
      while (true) {
        suppressFocus(pollIntervalMs + 2000); // trava curta e renovada: o Orbitals não toma o foco antes do bringToFront
        const hwnd = await findVisibleStoreWindow(titleNeedle).catch(() => 0);
        if (hwnd > 0) {
          const sec = Math.round((now() - t0) / 1000);
          if (activeBoost.gameRunning || item.autoKey === 'commandcenter') {
            // Command Center é a tela do botão do Ally: sobe junto, mas só aparece quando o dono aperta o botão
            logc(`store app window visible after ${sec} s, left in background${activeBoost.gameRunning ? ' (game running)' : ''}: ${item.name}`);
          } else {
            suppressFocus(focusHoldAfterMs);
            await bringToFront(hwnd).catch(e => logc('bringToFront failed:', item.name, e.message));
            logc(`store app window visible after ${sec} s: ${item.name}${attempt ? ` (attempt ${attempt + 1}/${total})` : ''}`);
          }
          return true;
        }
        if (!procSeen && await procRunning()) {
          procSeen = true;
          logc(`store app process appeared after ${Math.round((now() - tA) / 1000)} s:`, item.name);
          onStoreAppStep();
        }
        if (outcome && outcome.err && STORE_HANG_CODES.test(outcome.err)) { hungErr = outcome.err; break; }
        if (now() - tA >= waitMs) break;
        await sleep(pollIntervalMs);
      }

      lastProc = await procRunning();
      onStoreAppStep();
      let died = false;
      if (lastProc) {
        // (Ally, 21/12/2026) sem Explorer o Windows encerra o app logo depois de ele subir: só conta quem continua de pé
        suppressFocus(0);
        for (const tC = now(); lastProc && now() - tC < confirmMs;) { await sleep(pollIntervalMs); lastProc = await procRunning(); }
        died = !lastProc;
      }
      if (lastProc) {
        // (dono, 20/12/2026) Sem Explorer o Armoury Crate pode nunca mostrar janela, mas o processo rodando já faz
        // o M1/M2 funcionarem: fica em segundo plano e nunca é encerrado (encerrar só piorava: 0x80040900 em seguida)
        suppressFocus(0);
        logc(`store app running without visible window after ${Math.round((now() - t0) / 1000)} s${hungErr ? ` (activation ${hungErr})` : ''}, left in background: ${item.name}`);
        return true;
      }
      const why = died ? 'process closed by Windows right after starting' : hungErr ? `activation ${hungErr}` : `process not running after ${Math.round(waitMs / 1000)} s`;
      if (attempt === total - 1) {
        suppressFocus(0);
        const explorerRunning = await isExplorerShellRunning().catch(() => false);
        logc(`store app gave up after ${total} attempts (${why}), window not visible after ${Math.round((now() - t0) / 1000)} s: ${item.name} | explorer=${explorerRunning ? 'yes' : 'no'} | proc=no`);
        // sem processo nenhum: uma última ativação, solta e sem vigia, para o app ao menos rodar em segundo plano
        fireStoreActivation(item.aumid, item.name);
        logc('store app final activation, left in background without watchdog:', item.name);
        return false;
      }
      logc(`store app not started (${why}), retry ${attempt + 2}/${total}: ${item.name}`);
    }
    return false;
  }

  async function startCustomGamingApps({ storeDelayMs = 0 } = {}) {
    if (platform !== 'win32') return { started: 0 };
    const enabledApps = (cfg.customStartupApps || []).filter(a => a && a.enabled && (a.path || a.aumid));
    if (!enabledApps.length) return { started: 0 };
    const running = await getRunningProcessNames();
    let started = 0;

    for (const item of enabledApps) {
      if (item.aumid) {
        const hwnd = await findVisibleStoreWindow(item.name || item.procName).catch(() => 0);
        if (hwnd > 0) {
          logc('custom startup app already running, skipped:', item.name);
          continue;
        }
        // não segura os outros apps da lista enquanto aguarda a janela (até ~2 min com as novas tentativas)
        const go = () => activateStoreApp(item).catch(e => logc('store app activation error:', item.name, e.message)).then(onStoreAppSettled);
        if (storeDelayMs > 0) {
          logc(`store app delayed ${Math.round(storeDelayMs / 1000)} s after boot: ${item.name}`);
          const t = setTimeout(go, storeDelayMs);
          if (t.unref) t.unref();
        } else go();
        started++;
        continue;
      }
      try {
        if (!fs.existsSync(item.path)) { logc('custom startup app not found:', item.name, item.path); continue; }
        const procBase = path.basename(item.path, path.extname(item.path)).toLowerCase();
        if (hasExactProc(running, procBase)) { logc('custom startup app already running, skipped:', item.name); continue; }
        const cwd = path.dirname(item.path);
        const args = item.args ? (item.args.match(/(?:[^\s"]+|"[^"]*")+/g) || []).map(s => s.replace(/^"(.*)"$/, '$1')) : [];
        // Node escapes inner quotes as \" which cmd.exe does not understand, so a path with spaces
        // (C:\Program Files\...) failed silently. The command line now goes verbatim, wrapped for cmd /s /c.
        const launch = item.startMinimized
          ? { file: CMD_EXE(), argv: cmdStartArgs(`start "" /min "${item.path}"${item.args ? ' ' + item.args : ''}`), hide: true, verbatim: true }
          : { file: item.path, argv: args, hide: false, verbatim: false };
        await new Promise(resolve => {
          let done = false;
          const finish = ok => { if (!done) { done = true; resolve(ok); } };
          const c = spawn(launch.file, launch.argv, { cwd, windowsHide: launch.hide, detached: true, stdio: 'ignore', windowsVerbatimArguments: launch.verbatim });
          c.once('error', e => {
            // EACCES / ELEVATION_REQUIRED: the app asks for administrator rights (Armoury Crate, AMD tools)
            logc('failed to start custom gaming app:', item.name, e.code || '', e.message);
            finish(false);
          });
          c.once('exit', code => {
            if (code) logc('custom gaming app launcher exited with code', code, ':', item.name);
            finish(true);
          });
          setTimeout(() => finish(true), 800).unref();
          c.unref();
        }).then(ok => { if (ok) { started++; logc('started custom gaming app:', item.name); } });
      } catch (e) {
        logc('failed to start custom gaming app:', item.name, e.message);
      }
    }
    return { started };
  }

  // Armoury Crate e Lossless Scaling entram sozinhos na lista (ligados) na primeira vez que aparecem no PC.
  // autoDetectedStartup guarda o que já foi oferecido: se o dono tirar da lista, não volta.
  async function addDetectedStartupApps() {
    if (platform !== 'win32') return [];
    const detect = options.startupDetector || (o => require('./startup-app-detect').detectHandheldStartupApps(o));
    const done = new Set(Array.isArray(cfg.autoDetectedStartup) ? cfg.autoDetectedStartup : []);
    if (['armourycrate', 'commandcenter', 'lossless'].every(k => done.has(k))) return [];
    let found = [];
    try {
      found = await detect({ steamPath: typeof options.getSteamPath === 'function' ? options.getSteamPath() : '', log: (...a) => logc(...a) });
    } catch (e) { logc('startup app detection failed:', e.message); return []; }
    const added = [];
    for (const f of found || []) {
      if (!f || done.has(f.key)) continue;
      done.add(f.key);
      const dup = cfg.customStartupApps.some(a => (f.path && a.path && a.path.toLowerCase() === f.path.toLowerCase()) || (f.aumid && a.aumid === f.aumid));
      if (dup) continue;
      const norm = normalizeApp({ name: f.name, path: f.path || '', aumid: f.aumid, procName: f.procName, autoKey: f.key, startMinimized: f.key === 'lossless', enabled: true });
      if (norm) { cfg.customStartupApps.push(norm); added.push(norm.name); }
    }
    cfg.autoDetectedStartup = [...done];
    persistConfig();
    if (added.length) {
      logc('startup apps detected and added:', added.join(', '));
      try { onStateChanged(await getState()); } catch (e) { logc('state push after detection failed:', e.message); }
    }
    return added;
  }

  async function ensureGamingServicesNow() {
    if (options.servicesAdapter) return options.servicesAdapter(GAMING_SERVICES);
    if (platform !== 'win32') return 0;
    const scExe = path.join(process.env.WINDIR || 'C:\\Windows', 'System32', 'sc.exe');
    let ready = 0;
    for (const [svc] of GAMING_SERVICES) {
      const q = await execAsync(scExe, ['query', svc], { timeout: 2500 });
      if (!q.ok) continue;
      if (/STATE\s*:\s*4\s+RUNNING/i.test(q.stdout)) {
        ready++;
      } else if (/STATE\s*:\s*1\s+STOPPED/i.test(q.stdout)) {
        const st = await execAsync(scExe, ['start', svc], { timeout: 3000 });
        if (st.ok) ready++;
      }
    }
    return ready;
  }

  async function applyProcessQos(pid, restore = false) {
    if (!pid || pid <= 0) return 'NO_PID';
    if (options.qosAdapter) {
      return restore ? options.qosAdapter.restore(pid) : options.qosAdapter.boost(pid, cfg.disableEcoQos);
    }
    if (platform !== 'win32') return 'UNSUPPORTED';
    const script = ensureQosScript();
    if (!script) return 'NO_SCRIPT';
    const r = await execAsync(
      findPsExe(),
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, restore ? 'restore' : 'boost', String(pid)],
      { env: { ...process.env, MH_DISABLE_ECOQOS: cfg.disableEcoQos ? '1' : '0' } }
    );
    return r.stdout || r.error || 'DONE';
  }

  async function callQbtEndpoint(actionPath) {
    if (options.qbtPauseAdapter) return options.qbtPauseAdapter(actionPath);
    const rpCfg = typeof getRepackConfig === 'function' ? getRepackConfig() : null;
    const rawUrl = (rpCfg && rpCfg.qbtUrl) || 'http://127.0.0.1:8080';
    let parsed;
    try { parsed = new URL(rawUrl); } catch { return false; }
    const client = parsed.protocol === 'https:' ? https : http;
    const postForm = (pathname, body, cookie = '') => new Promise(resolve => {
      const buf = Buffer.from(body, 'utf8');
      const req = client.request({
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
        path: pathname,
        method: 'POST',
        timeout: 2200,
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': buf.length,
          Referer: parsed.origin,
          Origin: parsed.origin,
          ...(cookie ? { Cookie: cookie } : {})
        }
      }, res => {
        res.resume();
        res.on('end', () => resolve({ status: res.statusCode || 0, headers: res.headers || {} }));
      });
      req.on('timeout', () => { req.destroy(); resolve({ status: 0, headers: {} }); });
      req.on('error', () => resolve({ status: 0, headers: {} }));
      req.end(buf);
    });

    let cookie = '';
    if (rpCfg && (rpCfg.qbtUser || rpCfg.qbtPass)) {
      const login = await postForm('/api/v2/auth/login', `username=${encodeURIComponent(rpCfg.qbtUser || 'admin')}&password=${encodeURIComponent(rpCfg.qbtPass || '')}`);
      const sc = login.headers['set-cookie'];
      if (Array.isArray(sc) && sc[0]) cookie = sc[0].split(';')[0];
    }
    const r = await postForm(actionPath, 'hashes=all', cookie);
    if (r.status === 404 && actionPath.includes('/pause')) {
      // qBittorrent v5+ renamed /pause -> /stop and /resume -> /start
      const v5 = await postForm('/api/v2/torrents/stop', 'hashes=all', cookie);
      return v5.status >= 200 && v5.status < 300;
    }
    if (r.status === 404 && actionPath.includes('/resume')) {
      const v5 = await postForm('/api/v2/torrents/start', 'hashes=all', cookie);
      return v5.status >= 200 && v5.status < 300;
    }
    return r.status >= 200 && r.status < 300;
  }

  async function onGameStart(gameId) {
    activeBoost.gameRunning = true;
    activeBoost.gameId = String(gameId || '');
    activeBoost.pids.clear();
    if (!cfg.gameBoostEnabled) return;

    const notes = [];
    try {
      if (cfg.highPerfPowerPlan) {
        const cur = await powerAdapter.getActiveScheme();
        const schemes = await powerAdapter.listSchemes();
        const target = schemes.find(s => s.guid === ULTIMATE_PERF_GUID)
          || schemes.find(s => s.guid === HIGH_PERF_GUID)
          || schemes.find(s => /ultimate|desempenho máximo|alto desempenho|high performance/i.test(s.name));
        if (target && (!cur || cur.guid !== target.guid)) {
          activeBoost.savedPowerGuid = cur ? cur.guid : BALANCED_GUID;
          if (await powerAdapter.setActiveScheme(target.guid)) {
            activeBoost.appliedPowerGuid = target.guid;
            notes.push(`Energia: ${target.name || 'Alto Desempenho'}`);
          }
        }
      }
      if (cfg.ensureGamingServices) {
        const n = await ensureGamingServicesNow();
        if (n > 0) notes.push(`${n} serviços gamer ativos`);
      }
      if (cfg.pauseQbtOnGame) {
        const paused = await callQbtEndpoint('/api/v2/torrents/pause');
        if (paused) {
          activeBoost.qbtPausedByUs = true;
          notes.push('qBittorrent pausado');
        }
      }
    } catch (e) {
      logc('onGameStart boost warning:', e.message);
    }
    activeBoost.lastBoostSummary = notes.join(' · ');
    if (notes.length) logc('Game Boost activated for', gameId, '->', activeBoost.lastBoostSummary);
  }

  async function onGamePid(pid) {
    const p = Number(pid) || 0;
    if (!p || !cfg.gameBoostEnabled) return null;
    activeBoost.pids.add(p);
    const res = await applyProcessQos(p, false);
    logc('Game Execution QoS applied to PID', p, '->', res);
    return res;
  }

  async function onGameEnd() {
    const pids = [...activeBoost.pids];
    const savedScheme = activeBoost.savedPowerGuid;
    const wasQbtPaused = activeBoost.qbtPausedByUs;

    activeBoost.gameRunning = false;
    activeBoost.gameId = '';
    activeBoost.pids.clear();
    activeBoost.savedPowerGuid = '';
    activeBoost.appliedPowerGuid = '';
    activeBoost.qbtPausedByUs = false;

    for (const pid of pids) {
      await applyProcessQos(pid, true).catch(() => {});
    }
    if (savedScheme) {
      await powerAdapter.setActiveScheme(savedScheme).catch(() => {});
      logc('Restored previous Windows power scheme:', savedScheme);
    }
    if (wasQbtPaused) {
      await callQbtEndpoint('/api/v2/torrents/resume').catch(() => {});
      logc('Resumed qBittorrent downloads after game exit');
    }
  }

  function shouldSkipUserStartupItem(name, cmdOrPath) {
    const hay = `${name || ''} ${cmdOrPath || ''}`.toLowerCase();
    return BLOCKED_STARTUP_TOKENS.some(tok => hay.includes(tok));
  }

  async function runDeferredUserStartupApps() {
    if (options.explorerAdapter && options.explorerAdapter.runUserStartupApps) {
      return options.explorerAdapter.runUserStartupApps();
    }
    if (platform !== 'win32' || desktopRestoredOnce) return 0;
    desktopRestoredOnce = true;
    let count = 0;

    // 1. User Startup folder (%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup)
    const startupDir = path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');
    let startupFiles = [];
    try { startupFiles = await fs.promises.readdir(startupDir); } catch (e) { if (e.code !== 'ENOENT') logc('startup folder read failed:', e.message); }
    for (const file of startupFiles) {
      if (!/\.(lnk|exe|bat|cmd)$/i.test(file)) continue;
      const full = path.join(startupDir, file);
      if (shouldSkipUserStartupItem(file, full)) continue;
      try {
        const c = spawn(CMD_EXE(), cmdStartArgs(`start "" "${full}"`), { windowsHide: true, detached: true, stdio: 'ignore', windowsVerbatimArguments: true });
        c.on('error', e => logc('startup shortcut failed:', file, e.message));
        c.unref();
        count++;
      } catch (e) { logc('startup shortcut failed:', file, e.message); }
    }

    // 2. HKCU\Software\Microsoft\Windows\CurrentVersion\Run
    const regExe = path.join(process.env.WINDIR || 'C:\\Windows', 'System32', 'reg.exe');
    const r = await execAsync(regExe, ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run']);
    if (r.ok) {
      for (const line of r.stdout.split(/\r?\n/)) {
        const m = /^\s+(.+?)\s+REG_(?:EXPAND_)?SZ\s+(.+)$/i.exec(line);
        if (!m) continue;
        const valName = m[1].trim();
        const valCmd = m[2].trim();
        if (!valCmd || shouldSkipUserStartupItem(valName, valCmd)) continue;
        try {
          const c = spawn(CMD_EXE(), cmdStartArgs(valCmd), { windowsHide: true, detached: true, stdio: 'ignore', windowsVerbatimArguments: true });
          c.on('error', e => logc('startup Run entry failed:', valName, e.message));
          c.unref();
          count++;
        } catch (e) { logc('startup Run entry failed:', valName, e.message); }
      }
    }
    logc('Restored deferred user startup apps:', count);
    return count;
  }

  async function startExplorerAndWait() {
    if (options.explorerAdapter && options.explorerAdapter.startExplorer) {
      await options.explorerAdapter.startExplorer();
      return;
    }
    const exp = path.join(process.env.WINDIR || 'C:\\Windows', 'System32', '..', 'explorer.exe');
    const targetExp = fs.existsSync(exp) ? path.resolve(exp) : 'explorer.exe';
    const c = spawn(targetExp, [], { detached: true, stdio: 'ignore' });
    c.on('error', e => logc('explorer start failed:', e.message));
    c.unref();
    // Wait up to 4s for Shell_TrayWnd so minimizing Meu Hub lands on a live taskbar/desktop
    for (let i = 0; i < 16; i++) {
      await new Promise(r => setTimeout(r, 250));
      if (await isExplorerShellRunning()) break;
    }
  }

  // "Fechar Orbitals" in Console Boot: the desktop comes up BEFORE Orbitals closes, so the guardian finds Explorer
  // running and steps aside (no black screen, no relaunch). An update restart skips it: the console must come back.
  async function ensureDesktopBeforeQuit({ reason = '' } = {}) {
    if (updaterRestart) {
      logc(`quit (${reason}): update restart, Explorer stays off`);
      return { ok: true, skipped: true, explorerStarted: false };
    }
    if (platform !== 'win32') return { ok: true, skipped: true, explorerStarted: false };
    try {
      if (await isExplorerShellRunning()) {
        desktopEnsured = true;
        return { ok: true, skipped: false, explorerStarted: false };
      }
      await startExplorerAndWait();
      desktopEnsured = true;
      logc(`quit (${reason}): Explorer started before closing`);
      return { ok: true, skipped: false, explorerStarted: true };
    } catch (e) {
      logc(`quit (${reason}): Explorer did not start:`, e.message);
      return { ok: false, skipped: false, explorerStarted: false, error: e.message };
    }
  }

  // The updater is about to close Orbitals and start the new version: tell the guardian (pending-restart.flag) to wait
  // for it, or start it again, instead of going to Windows.
  function markUpdaterRestart() {
    updaterRestart = true;
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(pendingRestartPath, JSON.stringify({ at: Date.now() }), 'utf8');
    } catch (e) {
      logc('pending-restart flag not written:', e.message);
    }
    return true;
  }

  // Safety net for every other way out (window closed, quit combo) while booted as the shell: a detached guardian
  // brings Explorer up a few seconds after Orbitals is gone. Never for power actions or an update restart; once only.
  function ensureDesktopDetachedIfNeeded({ isPowerAction = false } = {}) {
    if (updaterRestart || isPowerAction || detachedNetRan || desktopEnsured) return false;
    if (platform !== 'win32') return false;
    if (!(Array.isArray(argv) && argv.includes('--console-shell-boot'))) return false;
    detachedNetRan = true;
    try {
      if (options.explorerAdapter && options.explorerAdapter.ensureDetached) return !!options.explorerAdapter.ensureDetached();
      const hostExe = path.join(binDir, 'MeuHubShellHost.exe');
      if (!fs.existsSync(hostExe)) return false;
      const c = spawn(hostExe, ['--ensure-explorer'], { detached: true, stdio: 'ignore', windowsHide: true });
      c.on('error', e => logc('desktop safety net failed:', e.message));
      c.unref();
      return true;
    } catch (e) {
      logc('desktop safety net failed:', e.message);
      return false;
    }
  }

  async function enterDesktopMode(opts = {}) {
    let explorerStarted = false;
    let restoredApps = 0;

    if (platform === 'win32') {
      const running = await isExplorerShellRunning();
      if (!running) {
        await startExplorerAndWait();
        explorerStarted = true;
        logc('Explorer desktop shell started on demand.');
      }

      const wantRestore = opts.restoreStartupApps !== undefined ? !!opts.restoreStartupApps : !!cfg.restoreStartupAppsOnDesktop;
      if (explorerStarted && wantRestore) {
        restoredApps = await runDeferredUserStartupApps();
      }
    }

    const st = await getState();
    onStateChanged(st);
    return { ok: true, explorerStarted, restoredApps, state: st };
  }

  async function startup() {
    loadConfig();
    const bootedInShell = Array.isArray(argv) && argv.includes('--console-shell-boot');
    if (platform === 'win32') {
      (async () => { if (bootedInShell || !(await isExplorerShellRunning())) await startVolumeKeeper(); })()
        .catch(e => logc('volume keeper failed:', e.message));
    }
    // [perf] once the registry has answered (off the main process), not before the window
    syncShellStateFromRegistry().then(() => {
      if (!(cfg.shellBootEnabled && platform === 'win32')) return;
      try {
        const newer = newerTargetElsewhere();
        if (newer) logc('boot target kept on the newer version installed:', newer);
        else writeShellTargetManifest(); // fast (pure JSON write)
      } catch (e) {
        logc('shell host refresh skipped:', e.message);
      }
      // A guardian compiled by an older Orbitals is rebuilt off the main process (it takes effect at the next sign-in).
      // Through the shared flight: two builds at once would write the same .new.exe and could leave no guardian at all
      ensureShellHostReady().catch(e => logc('shell host rebuild skipped:', e.message));
    });
    // Defer background service checks & custom gaming startup apps slightly so they never block first paint
    // [FORK] 14/12/2026: os apps de inicialização (Armoury Crate, Lossless Scaling…) são do boot console. Aberto pela
    // área de trabalho, o Orbitals não abre nenhum deles
    if (!bootedInShell) return;
    const t = setTimeout(() => {
      if (cfg.ensureGamingServices) {
        ensureGamingServicesNow().catch(() => {});
      }
      addDetectedStartupApps()
        .catch(e => logc('startup app detection error:', e.message))
        .then(() => startCustomGamingApps({ storeDelayMs: options.storeAppBootDelayMs != null ? Math.max(0, Number(options.storeAppBootDelayMs) || 0) : (Number(cfg.storeAppBootDelaySec) || 0) * 1000 }))
        .catch(e => logc('custom startup apps error:', e.message));
    }, startupAppsDelayMs);
    if (t.unref) t.unref();
  }

  async function getState() {
    await syncShellStateFromRegistry();
    const bootedAsShell = Array.isArray(argv) && argv.includes('--console-shell-boot');
    const explorerRunning = await isExplorerShellRunning();
    const activePower = platform === 'win32' ? await powerAdapter.getActiveScheme().catch(() => null) : null;
    return {
      config: { ...cfg, customStartupApps: (cfg.customStartupApps || []).map(a => ({ ...a })) },
      session: {
        bootedAsConsoleShell: bootedAsShell,
        explorerRunning,
        gameRunning: activeBoost.gameRunning,
        boostedPids: [...activeBoost.pids],
        lastBoostSummary: activeBoost.lastBoostSummary,
        activePowerPlan: activePower ? (activePower.name || activePower.guid) : 'Padrão do Sistema',
        shellRegistered: cfg.shellBootEnabled
      }
    };
  }

  loadConfig();

  return {
    getConfig: () => ({ ...cfg }),
    getState,
    updateConfig,
    setShellBootEnabled,
    adoptShellBoot,
    addCustomStartupApp,
    removeCustomStartupApp,
    startCustomGamingApps,
    addDetectedStartupApps,
    activateStoreApp,
    activateStoreOnce,
    fireStoreActivation,
    findVisibleStoreWindow,
    bringToFront,
    enterDesktopMode,
    ensureDesktopBeforeQuit,
    markUpdaterRestart,
    ensureDesktopDetachedIfNeeded,
    startup,
    onGameStart,
    onGamePid,
    onGameEnd,
    compileShellHostExe: () => compiler()
  };
}

module.exports = {
  cmdStartArgs,
  STORE_ACTIVATE_PS,
  createConsoleBootManager,
  compileShellHostExe,
  compileShellHostExeAsync,
  swapShellHost,
  SHELL_HOST_CS,
  HIGH_PERF_GUID,
  ULTIMATE_PERF_GUID
};
