'use strict';
// [FORK] Alternador de janelas abertas (filtrando janelas cloaked do DWM e
// resolvendo apps UWP) + controles rápidos de Tela, Energia e Lossless Scaling
// (brilho WMI, taxa de atualização Hz, HDR nativo do Windows, perfil de energia).

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const POWER_PLANS = {
  economia: 'a1841308-3541-4fab-bc81-f71556f20b4a',
  equilibrado: '381b4222-f694-41f0-9685-ff5bb260df2e',
  desempenho: '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c'
};

function normalizePowerPlan(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'economia' || s.includes('a1841308') || s.includes('power saver') || s.includes('economia')) return 'economia';
  if (s === 'desempenho' || s.includes('8c5e7fda') || s.includes('high performance') || s.includes('alto desempenho') || s.includes('ultimate')) return 'desempenho';
  return 'equilibrado';
}

function sanitizeIconDataUrl(raw) {
  const s = String(raw || '').trim();
  return /^data:image\/png;base64,[A-Za-z0-9+/=]{16,40000}$/.test(s) ? s : '';
}

function sanitizeThumbDataUrl(raw) {
  const s = String(raw || '').trim();
  return /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]{32,500000}$/.test(s) ? s : '';
}

function parseWindowsOutput(raw) {
  const arr = Array.isArray(raw) ? raw : (raw && typeof raw === 'object' ? [raw] : []);
  const out = [];
  const seen = new Set();
  for (const w of arr) {
    if (!w || typeof w !== 'object') continue;
    const hwnd = String(w.hwnd || '').trim();
    if (!/^\d+$/.test(hwnd) || seen.has(hwnd)) continue;
    seen.add(hwnd);
    out.push({
      hwnd,
      pid: Math.max(0, Math.round(Number(w.pid) || 0)),
      processName: String(w.processName || '').trim().slice(0, 64),
      title: String(w.title || '').trim().slice(0, 140),
      minimized: !!w.minimized,
      icon: sanitizeIconDataUrl(w.icon),
      thumbnail: sanitizeThumbDataUrl(w.thumbnail)
    });
  }
  return out;
}

function mergeWindowThumbnails(windows, sources) {
  if (!Array.isArray(windows) || !windows.length || !Array.isArray(sources) || !sources.length) return windows;
  const byHwnd = new Map();
  const byTitle = new Map();
  for (const s of sources) {
    if (!s || typeof s !== 'object') continue;
    const thumb = sanitizeThumbDataUrl(s.thumbnail);
    if (!thumb) continue;
    const m = /^window:(\d+):/i.exec(String(s.id || ''));
    if (m) byHwnd.set(m[1], thumb);
    const name = String(s.name || '').trim().toLowerCase();
    if (name && !byTitle.has(name)) byTitle.set(name, thumb);
  }
  return windows.map(w => {
    if (w.thumbnail) return w;
    const hit = byHwnd.get(w.hwnd) || (w.title ? byTitle.get(w.title.toLowerCase()) : '') || '';
    return hit ? { ...w, thumbnail: hit } : w;
  });
}

function parseDisplayRates(raw) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const ratesRaw = Array.isArray(d.rates) ? d.rates : (Number.isFinite(Number(d.rates)) ? [Number(d.rates)] : []);
  const rates = [...new Set(ratesRaw.map(n => Math.round(Number(n) || 0)).filter(n => n >= 24 && n <= 500))].sort((a, b) => a - b);
  return {
    width: Math.max(0, Math.round(Number(d.width) || 0)),
    height: Math.max(0, Math.round(Number(d.height) || 0)),
    hz: Math.max(0, Math.round(Number(d.hz) || 0)),
    rates
  };
}

function findLosslessScalingExe(extraPaths = []) {
  const candidates = [
    ...extraPaths,
    'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Lossless Scaling\\LosslessScaling.exe',
    'C:\\Program Files\\Steam\\steamapps\\common\\Lossless Scaling\\LosslessScaling.exe',
    'D:\\SteamLibrary\\steamapps\\common\\Lossless Scaling\\LosslessScaling.exe',
    'E:\\SteamLibrary\\steamapps\\common\\Lossless Scaling\\LosslessScaling.exe',
    'G:\\SteamLibrary\\steamapps\\common\\Lossless Scaling\\LosslessScaling.exe'
  ];
  for (const p of candidates) {
    try { if (p && fs.existsSync(p)) return p; } catch {}
  }
  return '';
}

const CS_HELPER = `
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;

public static class OrbitalsWinDisp {
  delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr hWndParent, EnumWindowsProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr hWnd, uint uCmd);
  [DllImport("user32.dll", EntryPoint="GetWindowLongPtrW")] static extern IntPtr GetWindowLongPtr(IntPtr hWnd, int nIndex);
  [DllImport("user32.dll", EntryPoint="GetClassLongPtrW")] static extern IntPtr GetClassLongPtr(IntPtr hWnd, int nIndex);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowTextW(IntPtr hWnd, StringBuilder lpString, int nMaxCount);
  [DllImport("user32.dll")] static extern int GetWindowTextLengthW(IntPtr hWnd);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] static extern bool PostMessageW(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);
  [DllImport("user32.dll")] static extern IntPtr SendMessageTimeoutW(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam, uint fuFlags, uint uTimeout, out IntPtr lpdwResult);
  [DllImport("user32.dll")] static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out int pvAttribute, int cbAttribute);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint dwDesiredAccess, bool bInheritHandle, uint dwProcessId);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr hObject);
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode)] static extern bool QueryFullProcessImageNameW(IntPtr hProcess, int dwFlags, StringBuilder lpExeName, ref int lpdwSize);

  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
  struct DEVMODE {
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst=32)] public string dmDeviceName;
    public short dmSpecVersion, dmDriverVersion, dmSize, dmDriverExtra;
    public int dmFields, dmPositionX, dmPositionY, dmDisplayOrientation, dmDisplayFixedOutput;
    public short dmColor, dmDuplex, dmYResolution, dmTTOption, dmCollate;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst=32)] public string dmFormName;
    public short dmLogPixels;
    public int dmBitsPerPel, dmPelsWidth, dmPelsHeight, dmDisplayFlags, dmDisplayFrequency;
    public int dmICMMethod, dmICMIntent, dmMediaType, dmDitherType, dmReserved1, dmReserved2, dmPanningWidth, dmPanningHeight;
  }
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern bool EnumDisplaySettingsW(string devName, int modeNum, ref DEVMODE dm);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int ChangeDisplaySettingsW(ref DEVMODE dm, int flags);

  [StructLayout(LayoutKind.Sequential)] struct LUID { public uint LowPart; public int HighPart; }
  [StructLayout(LayoutKind.Sequential)] struct DISPLAYCONFIG_DEVICE_INFO_HEADER { public uint type; public uint size; public LUID adapterId; public uint id; }
  [StructLayout(LayoutKind.Sequential)] struct DISPLAYCONFIG_GET_ADVANCED_COLOR_INFO { public DISPLAYCONFIG_DEVICE_INFO_HEADER header; public uint value; public uint colorEncoding; public uint bitsPerColorChannel; }
  [StructLayout(LayoutKind.Sequential)] struct DISPLAYCONFIG_SET_ADVANCED_COLOR_STATE { public DISPLAYCONFIG_DEVICE_INFO_HEADER header; public uint value; }
  [StructLayout(LayoutKind.Sequential)] struct DISPLAYCONFIG_PATH_SOURCE_INFO { public LUID adapterId; public uint id; public uint modeInfoIdx; public uint statusFlags; }
  [StructLayout(LayoutKind.Sequential)] struct DISPLAYCONFIG_PATH_TARGET_INFO { public LUID adapterId; public uint id; public uint modeInfoIdx; public uint outputTechnology; public uint rotation; public uint scaling; public ulong refreshRate; public uint scanLineOrdering; [MarshalAs(UnmanagedType.Bool)] public bool targetAvailable; public uint statusFlags; }
  [StructLayout(LayoutKind.Sequential)] struct DISPLAYCONFIG_PATH_INFO { public DISPLAYCONFIG_PATH_SOURCE_INFO sourceInfo; public DISPLAYCONFIG_PATH_TARGET_INFO targetInfo; public uint flags; }
  [DllImport("user32.dll")] static extern int GetDisplayConfigBufferSizes(uint flags, out uint numPaths, out uint numModes);
  [DllImport("user32.dll")] static extern int QueryDisplayConfig(uint flags, ref uint numPaths, [Out] DISPLAYCONFIG_PATH_INFO[] paths, ref uint numModes, byte[] modes, IntPtr currentTopology);
  [DllImport("user32.dll")] static extern int DisplayConfigGetDeviceInfo(ref DISPLAYCONFIG_GET_ADVANCED_COLOR_INFO packet);
  [DllImport("user32.dll")] static extern int DisplayConfigSetDeviceInfo(ref DISPLAYCONFIG_SET_ADVANCED_COLOR_STATE packet);

  static readonly HashSet<string> SkipProcs = new HashSet<string>(StringComparer.OrdinalIgnoreCase) {
    "Orbitals Game", "electron", "TextInputHost", "SearchHost", "StartMenuExperienceHost", "ShellExperienceHost", "SystemSettings"
  };

  static readonly Dictionary<string, string> IconCache = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

  static string GetProcessExePath(uint pid) {
    IntPtr hp = IntPtr.Zero;
    try {
      hp = OpenProcess(0x1000, false, pid); // PROCESS_QUERY_LIMITED_INFORMATION
      if (hp == IntPtr.Zero) return "";
      var sb = new StringBuilder(1024);
      int sz = sb.Capacity;
      return QueryFullProcessImageNameW(hp, 0, sb, ref sz) ? sb.ToString() : "";
    } catch { return ""; }
    finally { if (hp != IntPtr.Zero) CloseHandle(hp); }
  }

  static string IconToDataUrl(Icon ico) {
    if (ico == null) return "";
    try {
      using (var src = ico.ToBitmap())
      using (var bmp = new Bitmap(32, 32, PixelFormat.Format32bppArgb))
      using (var g = Graphics.FromImage(bmp))
      using (var ms = new MemoryStream()) {
        g.InterpolationMode = InterpolationMode.HighQualityBicubic;
        g.Clear(Color.Transparent);
        g.DrawImage(src, 0, 0, 32, 32);
        bmp.Save(ms, ImageFormat.Png);
        return "data:image/png;base64," + Convert.ToBase64String(ms.ToArray());
      }
    } catch { return ""; }
  }

  static string ExtractWindowIcon(IntPtr h, uint pid) {
    string exe = GetProcessExePath(pid);
    if (!string.IsNullOrEmpty(exe) && IconCache.ContainsKey(exe)) return IconCache[exe];
    string dataUrl = "";
    try {
      IntPtr hIcon = IntPtr.Zero;
      IntPtr res;
      if (SendMessageTimeoutW(h, 0x007F, new IntPtr(1), IntPtr.Zero, 2, 120, out res) != IntPtr.Zero && res != IntPtr.Zero) hIcon = res;
      if (hIcon == IntPtr.Zero && SendMessageTimeoutW(h, 0x007F, new IntPtr(2), IntPtr.Zero, 2, 120, out res) != IntPtr.Zero && res != IntPtr.Zero) hIcon = res;
      if (hIcon == IntPtr.Zero && SendMessageTimeoutW(h, 0x007F, IntPtr.Zero, IntPtr.Zero, 2, 120, out res) != IntPtr.Zero && res != IntPtr.Zero) hIcon = res;
      if (hIcon == IntPtr.Zero) hIcon = GetClassLongPtr(h, -14);
      if (hIcon == IntPtr.Zero) hIcon = GetClassLongPtr(h, -34);
      if (hIcon != IntPtr.Zero) {
        using (var ico = Icon.FromHandle(hIcon)) { dataUrl = IconToDataUrl(ico); }
      }
    } catch { }
    if (string.IsNullOrEmpty(dataUrl) && !string.IsNullOrEmpty(exe) && File.Exists(exe)) {
      try {
        using (var ico = Icon.ExtractAssociatedIcon(exe)) { dataUrl = IconToDataUrl(ico); }
      } catch { }
    }
    if (!string.IsNullOrEmpty(exe)) {
      if (IconCache.Count > 128) IconCache.Clear();
      IconCache[exe] = dataUrl;
    }
    return dataUrl;
  }

  public static string[] ListWindows() {
    var list = new List<string>();
    EnumWindows((h, _) => {
      try {
        if (!IsWindowVisible(h) || GetWindow(h, 4) != IntPtr.Zero) return true;
        int cloaked = 0;
        if (DwmGetWindowAttribute(h, 14, out cloaked, 4) == 0 && cloaked != 0) return true;
        long ex = GetWindowLongPtr(h, -20).ToInt64();
        if ((ex & 0x08000000L) != 0) return true; // WS_EX_NOACTIVATE
        if ((ex & 0x00000080L) != 0 && (ex & 0x00040000L) == 0) return true; // WS_EX_TOOLWINDOW
        int len = GetWindowTextLengthW(h);
        if (len <= 0) return true;
        var sb = new StringBuilder(len + 1);
        GetWindowTextW(h, sb, sb.Capacity);
        string title = sb.ToString().Trim();
        if (string.IsNullOrEmpty(title) || title == "Program Manager" || title == "Orbitals Game Home") return true;
        uint pid = 0; GetWindowThreadProcessId(h, out pid);
        if (pid == 0) return true;
        string pname = "";
        try { pname = Process.GetProcessById((int)pid).ProcessName; } catch { }
        if (string.Equals(pname, "ApplicationFrameHost", StringComparison.OrdinalIgnoreCase)) {
          uint childPid = 0;
          EnumChildWindows(h, (ch, __) => {
            uint cp = 0; GetWindowThreadProcessId(ch, out cp);
            if (cp != 0 && cp != pid) { childPid = cp; return false; }
            return true;
          }, IntPtr.Zero);
          if (childPid != 0) { pid = childPid; try { pname = Process.GetProcessById((int)pid).ProcessName; } catch { } }
        }
        if (SkipProcs.Contains(pname)) return true;
        string icon = ExtractWindowIcon(h, pid);
        list.Add(h.ToInt64() + "|" + pid + "|" + pname + "|" + (IsIconic(h) ? "1" : "0") + "|" + icon + "|" + title.Replace("|", " "));
      } catch { }
      return true;
    }, IntPtr.Zero);
    return list.ToArray();
  }

  public static bool FocusWindow(long hwndVal) {
    IntPtr h = new IntPtr(hwndVal);
    if (h == IntPtr.Zero) return false;
    if (IsIconic(h)) ShowWindow(h, 9);
    keybd_event(0x12, 0, 0, UIntPtr.Zero);
    keybd_event(0x12, 0, 2, UIntPtr.Zero);
    return SetForegroundWindow(h);
  }

  public static bool CloseWindow(long hwndVal) {
    IntPtr h = new IntPtr(hwndVal);
    return h != IntPtr.Zero && PostMessageW(h, 0x0010, IntPtr.Zero, IntPtr.Zero);
  }

  public static string GetDisplayRates() {
    DEVMODE cur = new DEVMODE(); cur.dmSize = (short)Marshal.SizeOf(typeof(DEVMODE));
    if (!EnumDisplaySettingsW(null, -1, ref cur)) return "0|0|0|";
    var rates = new SortedSet<int>();
    DEVMODE m = new DEVMODE(); m.dmSize = (short)Marshal.SizeOf(typeof(DEVMODE));
    for (int i = 0; EnumDisplaySettingsW(null, i, ref m); i++) {
      if (m.dmPelsWidth == cur.dmPelsWidth && m.dmPelsHeight == cur.dmPelsHeight && m.dmBitsPerPel == cur.dmBitsPerPel && m.dmDisplayFrequency >= 24)
        rates.Add(m.dmDisplayFrequency);
    }
    return cur.dmPelsWidth + "|" + cur.dmPelsHeight + "|" + cur.dmDisplayFrequency + "|" + string.Join(",", rates);
  }

  public static bool SetRefreshRate(int hz) {
    DEVMODE cur = new DEVMODE(); cur.dmSize = (short)Marshal.SizeOf(typeof(DEVMODE));
    if (!EnumDisplaySettingsW(null, -1, ref cur)) return false;
    cur.dmDisplayFrequency = hz;
    cur.dmFields = 0x00400000; // DM_DISPLAYFREQUENCY
    return ChangeDisplaySettingsW(ref cur, 0) == 0;
  }

  public static string GetHdrState() {
    try {
      uint np = 0, nm = 0;
      if (GetDisplayConfigBufferSizes(2, out np, out nm) != 0 || np == 0) return "0|0";
      var paths = new DISPLAYCONFIG_PATH_INFO[np];
      var modes = new byte[Math.Max(1, (int)nm) * 64];
      if (QueryDisplayConfig(2, ref np, paths, ref nm, modes, IntPtr.Zero) != 0) return "0|0";
      var info = new DISPLAYCONFIG_GET_ADVANCED_COLOR_INFO();
      info.header.type = 9; // GET_ADVANCED_COLOR_INFO
      info.header.size = (uint)Marshal.SizeOf(typeof(DISPLAYCONFIG_GET_ADVANCED_COLOR_INFO));
      info.header.adapterId = paths[0].targetInfo.adapterId;
      info.header.id = paths[0].targetInfo.id;
      if (DisplayConfigGetDeviceInfo(ref info) != 0) return "0|0";
      bool sup = (info.value & 1u) != 0;
      bool en = (info.value & 2u) != 0;
      return (sup ? "1" : "0") + "|" + (en ? "1" : "0");
    } catch { return "0|0"; }
  }

  public static bool SetHdrState(bool enable) {
    try {
      uint np = 0, nm = 0;
      if (GetDisplayConfigBufferSizes(2, out np, out nm) != 0 || np == 0) return false;
      var paths = new DISPLAYCONFIG_PATH_INFO[np];
      var modes = new byte[Math.Max(1, (int)nm) * 64];
      if (QueryDisplayConfig(2, ref np, paths, ref nm, modes, IntPtr.Zero) != 0) return false;
      var pkt = new DISPLAYCONFIG_SET_ADVANCED_COLOR_STATE();
      pkt.header.type = 10; // SET_ADVANCED_COLOR_STATE
      pkt.header.size = (uint)Marshal.SizeOf(typeof(DISPLAYCONFIG_SET_ADVANCED_COLOR_STATE));
      pkt.header.adapterId = paths[0].targetInfo.adapterId;
      pkt.header.id = paths[0].targetInfo.id;
      pkt.value = enable ? 1u : 0u;
      return DisplayConfigSetDeviceInfo(ref pkt) == 0;
    } catch { return false; }
  }

  public static void SendCtrlAltS() {
    keybd_event(0x11, 0, 0, UIntPtr.Zero); // Ctrl
    keybd_event(0x12, 0, 0, UIntPtr.Zero); // Alt
    keybd_event(0x53, 0, 0, UIntPtr.Zero); // S
    keybd_event(0x53, 0, 2, UIntPtr.Zero);
    keybd_event(0x12, 0, 2, UIntPtr.Zero);
    keybd_event(0x11, 0, 2, UIntPtr.Zero);
  }
}
`;

function buildWorkerScript() {
  return `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
${CS_HELPER}
"@

function Get-Brightness {
  try {
    $b = Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightness -ErrorAction Stop | Select-Object -First 1
    if ($b) { return @{ supported = $true; level = [int]$b.CurrentBrightness } }
  } catch {}
  return @{ supported = $false; level = 0 }
}

function Get-Display {
  $raw = [OrbitalsWinDisp]::GetDisplayRates()
  $p = ([string]$raw).Split('|')
  $rates = @()
  if ($p.Length -ge 4 -and $p[3]) { $rates = @($p[3].Split(',') | ForEach-Object { [int]$_ }) }
  return @{ width = [int]$p[0]; height = [int]$p[1]; hz = [int]$p[2]; rates = $rates }
}

function Get-Hdr {
  $raw = [OrbitalsWinDisp]::GetHdrState()
  $p = ([string]$raw).Split('|')
  return @{ supported = ($p[0] -eq '1'); enabled = ($p[1] -eq '1') }
}

function Get-PowerPlan {
  $out = (& powercfg /getactivescheme 2>$null) -join ' '
  if ($out -match 'a1841308-3541-4fab-bc81-f71556f20b4a') { return @{ plan = 'economia' } }
  if ($out -match '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c') { return @{ plan = 'desempenho' } }
  return @{ plan = 'equilibrado' }
}

Write-Output '{"ready":true}'
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  if (-not $line.Trim()) { continue }
  $id = 0
  try {
    $req = $line | ConvertFrom-Json
    $id = [int]$req.id
    $cmd = [string]$req.cmd
    $res = @{ ok = $false }
    switch ($cmd) {
      'listWindows' {
        $rows = [OrbitalsWinDisp]::ListWindows()
        $wins = @()
        foreach ($r in $rows) {
          $p = ([string]$r).Split('|', 6)
          if ($p.Length -ge 6) {
            $wins += @{ hwnd = $p[0]; pid = [int]$p[1]; processName = $p[2]; minimized = ($p[3] -eq '1'); icon = $p[4]; title = $p[5] }
          }
        }
        $res = @{ ok = $true; windows = $wins }
      }
      'focusWindow' {
        $ok = [OrbitalsWinDisp]::FocusWindow([long]$req.hwnd)
        $res = @{ ok = $ok }
      }
      'closeWindow' {
        $ok = [OrbitalsWinDisp]::CloseWindow([long]$req.hwnd)
        $res = @{ ok = $ok }
      }
      'displayPower' {
        $lsProc = Get-Process -Name 'LosslessScaling' -ErrorAction SilentlyContinue | Select-Object -First 1
        $res = @{
          ok = $true
          brightness = (Get-Brightness)
          display = (Get-Display)
          hdr = (Get-Hdr)
          power = (Get-PowerPlan)
          losslessRunning = [bool]$lsProc
        }
      }
      'setBrightness' {
        $lvl = [Math]::Max(0, [Math]::Min(100, [int]$req.level))
        $ok = $false
        try {
          $m = Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightnessMethods -ErrorAction Stop | Select-Object -First 1
          if ($m) { Invoke-CimMethod -InputObject $m -MethodName WmiSetBrightness -Arguments @{ Timeout = 1; Brightness = $lvl } | Out-Null; $ok = $true }
        } catch {}
        $res = @{ ok = $ok; brightness = (Get-Brightness) }
      }
      'setRefreshRate' {
        $hz = [int]$req.hz
        $ok = [OrbitalsWinDisp]::SetRefreshRate($hz)
        $res = @{ ok = $ok; display = (Get-Display) }
      }
      'setHdr' {
        $ok = [OrbitalsWinDisp]::SetHdrState([bool]$req.enabled)
        Start-Sleep -Milliseconds 150
        $res = @{ ok = $ok; hdr = (Get-Hdr) }
      }
      'setPowerPlan' {
        $guid = [string]$req.guid
        $ok = $false
        if ($guid -match '^[0-9a-f-]{36}$') {
          & powercfg /setactive $guid 2>$null | Out-Null
          $ok = ($LASTEXITCODE -eq 0)
        }
        $res = @{ ok = $ok; power = (Get-PowerPlan) }
      }
      'sendLosslessKey' {
        [OrbitalsWinDisp]::SendCtrlAltS()
        $res = @{ ok = $true }
      }
    }
    $out = @{ id = $id; ok = $true; data = $res } | ConvertTo-Json -Depth 6 -Compress
    Write-Output $out
  } catch {
    $out = @{ id = $id; ok = $false; error = $_.Exception.Message } | ConvertTo-Json -Compress
    Write-Output $out
  }
}
`;
}

function createWindowsDisplayManager({ log = () => {}, callFn = null, findLossless = findLosslessScalingExe, captureWindows = null } = {}) {
  let proc = null;
  let ps1Path = '';
  let readyPromise = null;
  let seq = 0;
  let buf = '';
  const pending = new Map();

  function failAll(msg) {
    for (const [, p] of pending) { clearTimeout(p.t); p.reject(new Error(msg)); }
    pending.clear();
  }

  function ensureWorker() {
    if (process.platform !== 'win32') return Promise.reject(new Error('Disponível apenas no Windows.'));
    if (proc && !proc.killed && readyPromise) return readyPromise;
    ps1Path = path.join(os.tmpdir(), `orbitals-windisp-${process.pid}-${Date.now()}.ps1`);
    fs.writeFileSync(ps1Path, buildWorkerScript(), 'utf8');
    proc = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps1Path], {
      windowsHide: true, stdio: ['pipe', 'pipe', 'pipe']
    });
    buf = '';
    readyPromise = new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) { settled = true; reject(new Error('Worker de tela/janelas não respondeu.')); }
      }, 12000);
      if (timer.unref) timer.unref();
      proc.stdout.setEncoding('utf8');
      proc.stdout.on('data', chunk => {
        buf += chunk;
        let idx;
        while ((idx = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (!line) continue;
          let msg;
          try { msg = JSON.parse(line); } catch { continue; }
          if (msg.ready) {
            if (!settled) { settled = true; clearTimeout(timer); resolve(); }
            continue;
          }
          const entry = pending.get(msg.id);
          if (entry) {
            pending.delete(msg.id);
            clearTimeout(entry.t);
            if (msg.ok) entry.resolve(msg.data);
            else entry.reject(new Error(msg.error || 'Erro no worker.'));
          }
        }
      });
      proc.on('exit', () => {
        if (!settled) { settled = true; clearTimeout(timer); reject(new Error('Worker encerrado.')); }
        failAll('Worker encerrado.');
        proc = null; readyPromise = null;
        try { if (ps1Path) fs.unlinkSync(ps1Path); } catch {}
      });
      proc.on('error', e => {
        log('[fork:windisp] erro:', e.message);
        if (!settled) { settled = true; clearTimeout(timer); reject(e); }
      });
    });
    return readyPromise;
  }

  async function call(cmd, payload = {}, timeoutMs = 6000) {
    if (typeof callFn === 'function') return callFn(cmd, payload);
    await ensureWorker();
    const id = ++seq;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { pending.delete(id); reject(new Error('Tempo esgotado em ' + cmd)); }, timeoutMs);
      if (t.unref) t.unref();
      pending.set(id, { resolve, reject, t });
      try { proc.stdin.write(JSON.stringify({ id, cmd, ...payload }) + '\n'); }
      catch (e) { pending.delete(id); clearTimeout(t); reject(e); }
    });
  }

  async function captureWindowThumbs() {
    if (typeof captureWindows !== 'function') return [];
    let tmr = null;
    try {
      const list = await Promise.race([
        Promise.resolve(captureWindows()),
        new Promise(res => { tmr = setTimeout(() => res([]), 2500); if (tmr.unref) tmr.unref(); })
      ]);
      return Array.isArray(list) ? list : [];
    } catch (e) {
      log('[fork:windisp] thumb capture:', e && e.message);
      return [];
    } finally {
      if (tmr) clearTimeout(tmr);
    }
  }

  async function listOpenWindows() {
    const [r, thumbs] = await Promise.all([
      call('listWindows', {}, 5000),
      captureWindowThumbs()
    ]);
    const parsed = parseWindowsOutput(r && r.windows);
    return { ok: !!(r && r.ok), windows: mergeWindowThumbnails(parsed, thumbs) };
  }

  async function focusWindow(hwnd) {
    const clean = String(hwnd || '').trim();
    if (!/^\d+$/.test(clean)) return { ok: false };
    return call('focusWindow', { hwnd: clean }, 4000);
  }

  async function closeWindow(hwnd) {
    const clean = String(hwnd || '').trim();
    if (!/^\d+$/.test(clean)) return { ok: false };
    return call('closeWindow', { hwnd: clean }, 4000);
  }

  async function getDisplayPowerState() {
    const r = await call('displayPower', {}, 7000);
    const exe = findLossless();
    return {
      ok: !!(r && r.ok),
      brightness: r && r.brightness ? { supported: !!r.brightness.supported, level: Math.max(0, Math.min(100, Math.round(Number(r.brightness.level) || 0))) } : { supported: false, level: 0 },
      display: parseDisplayRates(r && r.display),
      hdr: r && r.hdr ? { supported: !!r.hdr.supported, enabled: !!r.hdr.enabled } : { supported: false, enabled: false },
      power: { plan: normalizePowerPlan(r && r.power && r.power.plan) },
      lossless: { installed: !!exe, running: !!(r && r.losslessRunning), exe }
    };
  }

  async function setBrightness(level) {
    const lvl = Math.max(0, Math.min(100, Math.round(Number(level) || 0)));
    return call('setBrightness', { level: lvl }, 5000);
  }

  async function setRefreshRate(hz) {
    const v = Math.round(Number(hz) || 0);
    if (v < 24 || v > 500) return { ok: false };
    const r = await call('setRefreshRate', { hz: v }, 5000);
    return { ok: !!(r && r.ok), display: parseDisplayRates(r && r.display) };
  }

  async function setHdr(enabled) {
    return call('setHdr', { enabled: !!enabled }, 5000);
  }

  async function setPowerPlan(plan) {
    const key = normalizePowerPlan(plan);
    const guid = POWER_PLANS[key];
    return call('setPowerPlan', { guid }, 5000);
  }

  async function toggleLosslessScaling() {
    const st = await getDisplayPowerState();
    if (st.lossless.running) {
      await call('sendLosslessKey', {}, 3000);
      return { ok: true, launched: false, running: true };
    }
    if (st.lossless.exe) {
      try {
        const p = spawn(st.lossless.exe, [], { detached: true, stdio: 'ignore', windowsHide: false });
        p.unref();
        return { ok: true, launched: true, running: true };
      } catch (e) {
        return { ok: false, error: e.message };
      }
    }
    return { ok: false, error: 'Lossless Scaling não encontrado na pasta da Steam.' };
  }

  function stop() {
    if (proc) { try { proc.kill(); } catch {} proc = null; }
    readyPromise = null;
    try { if (ps1Path) fs.unlinkSync(ps1Path); } catch {}
  }

  return {
    listOpenWindows,
    focusWindow,
    closeWindow,
    getDisplayPowerState,
    setBrightness,
    setRefreshRate,
    setHdr,
    setPowerPlan,
    toggleLosslessScaling,
    stop
  };
}

module.exports = {
  createWindowsDisplayManager,
  POWER_PLANS,
  normalizePowerPlan,
  parseWindowsOutput,
  mergeWindowThumbnails,
  parseDisplayRates,
  findLosslessScalingExe
};
