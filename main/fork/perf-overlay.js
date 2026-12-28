'use strict';
// [FORK] Native Performance & FPS Overlay Manager (Orbitals Console Theme)
// - Always-on-top, transparent, click-through Electron overlay window (zero DLL injection).
// - Levels: 0 = off, 1 = fps-only, 2 = compact bar, 3 = full card + frametime graph.
// - Telemetry sources (active ONLY while level > 0):
//   * CPU % & RAM GB: native Node.js os.cpus() / os.totalmem() (zero spawn overhead)
//   * NVIDIA GPU % / Temp / VRAM / Power / Clock: persistent `nvidia-smi -l 1` stream
//   * Live FPS / Frametime / Render API & CPU Temp: lightweight C# reader for RTSSSharedMemoryV2
//     & MAHMSharedMemory (zero admin needed, works seamlessly with MSI Afterburner/RTSS in background),
//     plus optional PresentMon CSV fallback if present.

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const OVERLAY_LEVELS = [0, 1, 2, 3];
const OVERLAY_POSITIONS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];

const LEVEL_META = {
  0: { id: 0, key: 'off', label: 'Desligado', shortLabel: 'OFF', width: 0, height: 0 },
  1: { id: 1, key: 'fps', label: 'Só FPS', shortLabel: 'FPS', width: 230, height: 46 },
  2: { id: 2, key: 'compact', label: 'Compacto', shortLabel: 'COMPACTO', width: 640, height: 46 },
  3: { id: 3, key: 'full', label: 'Completo', shortLabel: 'COMPLETO', width: 256, height: 472 }
};

const POSITION_LABELS = {
  'top-left': 'Superior esquerdo',
  'top-right': 'Superior direito',
  'bottom-left': 'Inferior esquerdo',
  'bottom-right': 'Inferior direito'
};

function normalizeLevel(v) {
  const n = Number(v);
  if (Number.isInteger(n) && n >= 0 && n <= 3) return n;
  return 0;
}

function normalizePosition(v) {
  const s = String(v || '').trim().toLowerCase();
  return OVERLAY_POSITIONS.includes(s) ? s : 'top-left';
}

function parseNvidiaSmiLine(line) {
  const raw = String(line || '').trim();
  if (!raw) return null;
  const parts = raw.split(',').map(s => s.trim());
  if (parts.length < 5) return null;
  const toNum = s => {
    if (!s || /\[?n\/a\]?/i.test(s) || /not supported/i.test(s)) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  };
  const name = parts[0] || '';
  const gpuPct = toNum(parts[1]);
  const gpuTemp = toNum(parts[2]);
  const vramUsedMb = toNum(parts[3]);
  const vramTotalMb = toNum(parts[4]);
  const gpuPowerW = parts.length > 5 ? toNum(parts[5]) : null;
  const gpuClockMhz = parts.length > 6 ? toNum(parts[6]) : null;
  if (!name && gpuPct === null && gpuTemp === null) return null;
  return {
    gpuName: name.replace(/^NVIDIA GeForce /i, '').trim() || name,
    gpuPct: gpuPct !== null ? Math.max(0, Math.min(100, Math.round(gpuPct))) : null,
    gpuTemp: gpuTemp !== null ? Math.round(gpuTemp) : null,
    vramUsedGb: vramUsedMb !== null ? Number((vramUsedMb / 1024).toFixed(1)) : null,
    vramTotalGb: vramTotalMb !== null ? Number((vramTotalMb / 1024).toFixed(1)) : null,
    gpuPowerW: gpuPowerW !== null ? Math.round(gpuPowerW) : null,
    gpuClockMhz: gpuClockMhz !== null ? Math.round(gpuClockMhz) : null
  };
}

function computeOnePercentLow(frametimesMs) {
  if (!Array.isArray(frametimesMs) || frametimesMs.length < 5) return null;
  const valid = frametimesMs.filter(x => Number.isFinite(x) && x > 0.2 && x < 2000).sort((a, b) => a - b);
  if (valid.length < 5) return null;
  const p99Idx = Math.min(valid.length - 1, Math.floor(valid.length * 0.99));
  const p99Ms = valid[p99Idx];
  if (!p99Ms || p99Ms <= 0) return null;
  return Math.max(1, Math.round(1000 / p99Ms));
}

function computeAvgFps(frametimesMs) {
  if (!Array.isArray(frametimesMs) || frametimesMs.length < 2) return null;
  const valid = frametimesMs.filter(x => Number.isFinite(x) && x > 0.2 && x < 2000);
  if (valid.length < 2) return null;
  const avgMs = valid.reduce((acc, v) => acc + v, 0) / valid.length;
  if (!avgMs || avgMs <= 0) return null;
  return Math.max(1, Math.round(1000 / avgMs));
}

function formatCpuName(rawModel) {
  const s = String(rawModel || '').trim();
  if (!s) return 'CPU';
  const cleaned = s
    .replace(/\(R\)|\(TM\)|\(C\)/gi, '')
    .replace(/\b\d+-Core Processor\b/gi, '')
    .replace(/\bCPU\s*@.*$/i, '')
    .replace(/\bProcessor\b/gi, '')
    .replace(/\bwith Radeon.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  const ryzen = cleaned.match(/AMD\s+Ryzen\s+([3579])\s+([A-Z0-9-]+)/i);
  if (ryzen) return `R${ryzen[1]} ${ryzen[2]}`;
  const intel = cleaned.match(/Intel\s+Core\s+(i[3579]-[A-Z0-9]+|Ultra\s+\d+\s+[A-Z0-9]+)/i);
  if (intel) return intel[1];
  return cleaned.slice(0, 22) || 'CPU';
}

function computeWindowBounds(area, level, position, margin = 18) {
  const meta = LEVEL_META[normalizeLevel(level)] || LEVEL_META[2];
  const w = Math.min(meta.width || 320, Math.max(160, (area.width || 1280) - margin * 2));
  const h = Math.min(meta.height || 46, Math.max(40, (area.height || 720) - margin * 2));
  const pos = normalizePosition(position);
  const x = pos.endsWith('right') ? Math.round(area.x + area.width - w - margin) : Math.round(area.x + margin);
  const y = pos.startsWith('bottom') ? Math.round(area.y + area.height - h - margin) : Math.round(area.y + margin);
  return { x, y, width: w, height: h };
}

// C# 5 compatible reader for RTSSSharedMemoryV2 (FPS/Frametime/API) and MAHMSharedMemory (CPU temp).
// Read-only, zero DLL injection, zero admin required.
const CS_SHARED_MEM_READER = `
using System;
using System.IO;
using System.IO.MemoryMappedFiles;
using System.Text;
using System.Runtime.InteropServices;

public static class OrbitalsPerfReader {
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

  private static string DecodeApi(uint flags) {
    uint api = flags & 0x0000FFFFu;
    switch (api) {
      case 1: return "GL";
      case 2: return "DD";
      case 3: return "DX8";
      case 4:
      case 5: return "DX9";
      case 6: return "DX10";
      case 7: return "DX11";
      case 8:
      case 9: return "DX12";
      case 10: return "VK";
      default: return "";
    }
  }

  public static string ReadJson() {
    int fps = -1;
    double ftMs = -1.0;
    string api = "";
    string src = "none";
    int cpuTemp = -1;

    uint fgPid = 0;
    try {
      IntPtr hw = GetForegroundWindow();
      if (hw != IntPtr.Zero) GetWindowThreadProcessId(hw, out fgPid);
    } catch {}

    // 1) RTSSSharedMemoryV2
    try {
      using (var mmf = MemoryMappedFile.OpenExisting("RTSSSharedMemoryV2", MemoryMappedFileRights.Read))
      using (var acc = mmf.CreateViewAccessor(0, 0, MemoryMappedFileAccess.Read)) {
        uint sig = acc.ReadUInt32(0);
        uint ver = acc.ReadUInt32(4);
        if (sig == 0x52545353u && ver >= 0x00020000u) {
          uint appEntrySize = acc.ReadUInt32(8);
          uint appArrOffset = acc.ReadUInt32(12);
          uint appArrSize = acc.ReadUInt32(16);
          uint lastFgPid = (ver >= 0x00020010u && appArrOffset >= 72) ? acc.ReadUInt32(68) : 0;
          if (appEntrySize >= 312 && appArrSize > 0 && appArrSize <= 256) {
            uint bestTime = 0;
            int bestRank = -1;
            int bestFps = -1;
            double bestFt = -1.0;
            string bestApi = "";
            uint nowTick = (uint)Environment.TickCount;

            for (uint i = 0; i < appArrSize; i++) {
              long off = (long)appArrOffset + (long)i * (long)appEntrySize;
              uint pid = acc.ReadUInt32(off + 0);
              if (pid == 0) continue;
              // szName is char[260] at offset 4, dwFlags at 264, dwTime0 at 268, dwTime1 at 272, dwFrames at 276, dwFrameTime at 280
              uint flags = acc.ReadUInt32(off + 264);
              uint t0 = acc.ReadUInt32(off + 268);
              uint t1 = acc.ReadUInt32(off + 272);
              uint frames = acc.ReadUInt32(off + 276);
              uint frameTimeUs = acc.ReadUInt32(off + 280);
              if (t1 == 0) continue;
              uint age = unchecked(nowTick - t1);
              if (age > 5000u) continue;

              int candFps = -1;
              double candFt = -1.0;
              if (frameTimeUs > 0 && frameTimeUs < 2000000u) {
                candFt = frameTimeUs / 1000.0;
                candFps = (int)Math.Round(1000000.0 / frameTimeUs);
              } else if (t1 > t0 && frames > 0) {
                double dt = (double)(t1 - t0);
                candFps = (int)Math.Round(frames * 1000.0 / dt);
                if (candFps > 0) candFt = 1000.0 / candFps;
              }
              if (candFps <= 0 || candFps > 2000) continue;

              string candApi = DecodeApi(flags);
              int rank = (fgPid != 0 && pid == fgPid) ? 3
                : (lastFgPid != 0 && pid == lastFgPid) ? 2
                : (!string.IsNullOrEmpty(candApi) ? 1 : 0);
              if (rank > bestRank || (rank == bestRank && (bestFps < 0 || t1 >= bestTime))) {
                bestRank = rank;
                bestTime = t1;
                bestFps = candFps;
                bestFt = candFt;
                bestApi = candApi;
              }
            }

            if (bestFps > 0) {
              fps = bestFps;
              ftMs = Math.Round(bestFt, 1);
              api = bestApi;
              src = "rtss";
            }
          }
        }
      }
    } catch {}

    // 2) MAHMSharedMemory (MSI Afterburner sensors -> CPU temp + fallback FPS/Frametime)
    try {
      using (var mmf = MemoryMappedFile.OpenExisting("MAHMSharedMemory", MemoryMappedFileRights.Read))
      using (var acc = mmf.CreateViewAccessor(0, 0, MemoryMappedFileAccess.Read)) {
        uint sig = acc.ReadUInt32(0);
        if (sig == 0x4D41484Du) {
          uint headerSize = acc.ReadUInt32(8);
          uint numEntries = acc.ReadUInt32(12);
          uint entrySize = acc.ReadUInt32(16);
          if (numEntries > 0 && numEntries <= 512 && entrySize >= 1320) {
            byte[] nameBuf = new byte[260];
            float mahmFps = -1f;
            float mahmFt = -1f;
            for (uint i = 0; i < numEntries; i++) {
              long off = (long)headerSize + (long)i * (long)entrySize;
              acc.ReadArray<byte>(off, nameBuf, 0, 260);
              int nul = Array.IndexOf<byte>(nameBuf, 0);
              string nm = Encoding.ASCII.GetString(nameBuf, 0, nul >= 0 ? nul : 260).Trim();
              if (cpuTemp < 0 && (nm.Equals("CPU temperature", StringComparison.OrdinalIgnoreCase) ||
                  nm.Equals("CPU package", StringComparison.OrdinalIgnoreCase))) {
                // szSrcName(260) + szSrcUnits(260) + szLocalizedSrcName(260) + szLocalizedSrcUnits(260) + szRecommendedFormat(260) = 1300
                float val = acc.ReadSingle(off + 1300);
                if (!float.IsNaN(val) && val > 10f && val < 130f) {
                  cpuTemp = (int)Math.Round(val);
                }
              } else if (fps < 0 && nm.Equals("Framerate", StringComparison.OrdinalIgnoreCase)) {
                float val = acc.ReadSingle(off + 1300);
                if (!float.IsNaN(val) && val > 0f && val < 2000f) mahmFps = val;
              } else if (fps < 0 && nm.Equals("Frametime", StringComparison.OrdinalIgnoreCase)) {
                float val = acc.ReadSingle(off + 1300);
                if (!float.IsNaN(val) && val > 0.2f && val < 2000f) mahmFt = val;
              }
            }
            if (fps < 0 && mahmFps > 0f) {
              fps = (int)Math.Round(mahmFps);
              ftMs = mahmFt > 0f ? Math.Round(mahmFt, 1) : Math.Round(1000.0 / fps, 1);
              src = "mahm";
            }
          }
        }
      }
    } catch {}

    return string.Format(
      System.Globalization.CultureInfo.InvariantCulture,
      "{{\\"fps\\":{0},\\"frametimeMs\\":{1},\\"api\\":\\"{2}\\",\\"source\\":\\"{3}\\",\\"cpuTemp\\":{4}}}",
      fps, ftMs, api, src, cpuTemp
    );
  }
}
`;

function createPerfOverlay({ dataDir, getMainWindow, diagnostics = null, log = () => {} }) {
  const logf = (...a) => { try { log('[fork:perf-overlay]', ...a); } catch {} };

  let level = 0;
  let lastNonZeroLevel = 2; // default to Compact bar when toggling on
  let position = 'top-left';
  let opaqueBg = true; // [FORK] true = cartão escuro; false = transparente com contorno escuro
  let guideOpen = false; // [FORK] quando o Guia está aberto, o HUD não compete pelo topo
  let win = null;
  let disposed = false;

  // Telemetry state
  let prevCpuTimes = null;
  let cpuPct = 0;
  let cpuTemp = null;
  let ramUsedGb = 0;
  let ramTotalGb = Number((os.totalmem() / 1073741824).toFixed(1));
  let ramPct = 0;
  let gpu = { gpuName: '', gpuPct: null, gpuTemp: null, vramUsedGb: null, vramTotalGb: null, gpuPowerW: null, gpuClockMhz: null };
  let fps = null;
  let frametimeMs = null;
  let renderApi = '';
  let fpsSource = 'none';
  let frametimeHistory = [];
  let cpuName = 'CPU';
  let cpuClockMhz = null;
  let cpuPowerW = null;

  // Background workers (only run when level > 0)
  let tickTimer = null;
  let nvProc = null;
  let nvRestartTimer = null;
  let rtssProc = null;
  let rtssRestartTimer = null;

  function sampleCpuAndRam() {
    try {
      const cpus = os.cpus();
      if (cpus && cpus[0]) {
        if (cpus[0].model) cpuName = formatCpuName(cpus[0].model);
        if (Number.isFinite(cpus[0].speed) && cpus[0].speed > 0) cpuClockMhz = Math.round(cpus[0].speed);
      }
      let idle = 0, total = 0;
      for (const c of cpus) {
        const t = c.times;
        idle += t.idle;
        total += t.user + t.nice + t.sys + t.irq + t.idle;
      }
      if (prevCpuTimes) {
        const dIdle = idle - prevCpuTimes.idle;
        const dTotal = total - prevCpuTimes.total;
        if (dTotal > 0) cpuPct = Math.max(0, Math.min(100, Math.round((1 - dIdle / dTotal) * 100)));
      }
      prevCpuTimes = { idle, total };
    } catch {}
    try {
      const total = os.totalmem();
      const free = os.freemem();
      const used = Math.max(0, total - free);
      ramTotalGb = Number((total / 1073741824).toFixed(1));
      ramUsedGb = Number((used / 1073741824).toFixed(1));
      ramPct = total > 0 ? Math.max(0, Math.min(100, Math.round((used / total) * 100))) : 0;
    } catch {}
  }

  function startNvidiaStream() {
    if (nvProc || disposed || level === 0) return;
    const exe = fs.existsSync('C:\\Windows\\System32\\nvidia-smi.exe')
      ? 'C:\\Windows\\System32\\nvidia-smi.exe'
      : 'nvidia-smi.exe';
    try {
      const p = spawn(exe, [
        '--query-gpu=name,utilization.gpu,temperature.gpu,memory.used,memory.total,power.draw,clocks.gr',
        '--format=csv,noheader,nounits',
        '-l', '1'
      ], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
      nvProc = p;
      let buf = '';
      p.stdout.on('data', chunk => {
        buf += chunk.toString('utf8');
        let idx;
        while ((idx = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          const parsed = parseNvidiaSmiLine(line);
          if (parsed) gpu = parsed;
        }
      });
      p.on('error', () => { if (nvProc === p) nvProc = null; });
      p.on('exit', () => {
        if (nvProc === p) nvProc = null;
        if (!disposed && level > 0 && !nvRestartTimer) {
          nvRestartTimer = setTimeout(() => { nvRestartTimer = null; startNvidiaStream(); }, 8000);
          if (nvRestartTimer.unref) nvRestartTimer.unref();
        }
      });
    } catch (e) {
      logf('nvidia-smi stream failed:', e.message);
      nvProc = null;
    }
  }

  function startRtssReader() {
    if (rtssProc || disposed || level === 0 || process.platform !== 'win32') return;
    try {
      const cacheDir = path.join(dataDir || os.tmpdir(), 'overlay');
      fs.mkdirSync(cacheDir, { recursive: true });
      const hash = crypto.createHash('sha1').update(CS_SHARED_MEM_READER).digest('hex').slice(0, 10);
      const dllPath = path.join(cacheDir, `perf-reader-${hash}.dll`);
      const csPath = path.join(cacheDir, `perf-reader-${hash}.cs`);
      if (!fs.existsSync(csPath)) fs.writeFileSync(csPath, CS_SHARED_MEM_READER, 'utf8');

      const psScript = [
        '$ErrorActionPreference = "SilentlyContinue";',
        `if (Test-Path -LiteralPath '${dllPath.replace(/'/g, "''")}') {`,
        `  Add-Type -Path '${dllPath.replace(/'/g, "''")}';`,
        '} else {',
        `  Add-Type -TypeDefinition (Get-Content -Raw -LiteralPath '${csPath.replace(/'/g, "''")}') -OutputAssembly '${dllPath.replace(/'/g, "''")}';`,
        `  Add-Type -Path '${dllPath.replace(/'/g, "''")}';`,
        '}',
        'while ($true) {',
        '  try { [Console]::Out.WriteLine([OrbitalsPerfReader]::ReadJson()); [Console]::Out.Flush(); } catch {}',
        '  Start-Sleep -Milliseconds 500;',
        '}'
      ].join(' ');

      const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe']
      });
      rtssProc = p;
      let errBuf = '';
      p.stderr.on('data', chunk => {
        errBuf += chunk.toString('utf8');
        if (errBuf.length > 512) errBuf = errBuf.slice(-512);
      });
      let buf = '';
      p.stdout.on('data', chunk => {
        buf += chunk.toString('utf8');
        let idx;
        while ((idx = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (!line.startsWith('{')) continue;
          try {
            const d = JSON.parse(line);
            if (typeof d.fps === 'number' && d.fps > 0) {
              fps = d.fps;
              frametimeMs = typeof d.frametimeMs === 'number' && d.frametimeMs > 0 ? d.frametimeMs : Number((1000 / d.fps).toFixed(1));
              renderApi = String(d.api || '');
              fpsSource = String(d.source || 'rtss');
              frametimeHistory.push(frametimeMs);
              if (frametimeHistory.length > 60) frametimeHistory.shift();
            } else {
              fps = null;
              frametimeMs = null;
              renderApi = '';
              fpsSource = 'none';
            }
            if (typeof d.cpuTemp === 'number' && d.cpuTemp > 10 && d.cpuTemp < 130) {
              cpuTemp = d.cpuTemp;
            }
          } catch {}
        }
      });
      p.on('error', err => {
        logf('rtss reader spawn error:', err.message);
        if (diagnostics) diagnostics.warn('overlay.rtss.spawn_error', { message: err.message });
        if (rtssProc === p) rtssProc = null;
      });
      p.on('exit', code => {
        if (errBuf.trim()) {
          logf('rtss reader stderr:', errBuf.trim());
          if (diagnostics) diagnostics.warn('overlay.rtss.stderr', { code, stderr: errBuf.trim() });
        }
        if (rtssProc === p) rtssProc = null;
        if (!disposed && level > 0 && !rtssRestartTimer) {
          rtssRestartTimer = setTimeout(() => { rtssRestartTimer = null; startRtssReader(); }, 10000);
          if (rtssRestartTimer.unref) rtssRestartTimer.unref();
        }
      });
    } catch (e) {
      logf('rtss reader start failed:', e.message);
      rtssProc = null;
    }
  }

  function stopTelemetry() {
    clearInterval(tickTimer); tickTimer = null;
    clearTimeout(nvRestartTimer); nvRestartTimer = null;
    clearTimeout(rtssRestartTimer); rtssRestartTimer = null;
    if (nvProc) { try { nvProc.kill(); } catch {} nvProc = null; }
    if (rtssProc) { try { rtssProc.kill(); } catch {} rtssProc = null; }
    prevCpuTimes = null;
    frametimeHistory = [];
    fps = null;
    frametimeMs = null;
    renderApi = '';
    fpsSource = 'none';
  }

  function buildSnapshot() {
    return {
      level,
      position,
      opaqueBg,
      fps,
      fps1Low: computeOnePercentLow(frametimeHistory),
      fpsAvg: computeAvgFps(frametimeHistory),
      frametimeMs,
      frametimeHistory: frametimeHistory.slice(-48),
      renderApi,
      fpsSource,
      cpuName,
      cpuPct,
      cpuTemp,
      cpuClockMhz,
      cpuPowerW,
      ramUsedGb,
      ramTotalGb,
      ramPct,
      gpuName: gpu.gpuName,
      gpuPct: gpu.gpuPct,
      gpuTemp: gpu.gpuTemp,
      vramUsedGb: gpu.vramUsedGb,
      vramTotalGb: gpu.vramTotalGb,
      gpuPowerW: gpu.gpuPowerW,
      gpuClockMhz: gpu.gpuClockMhz
    };
  }

  function pushToWindow() {
    if (!win || win.isDestroyed()) return;
    try { win.webContents.send('perf-overlay:update', buildSnapshot()); } catch {}
  }

  let tickCount = 0;

  function ensureTopmost() {
    if (!win || win.isDestroyed() || level === 0 || guideOpen) return;
    try {
      if (!win.isVisible()) win.showInactive();
      win.setAlwaysOnTop(true, 'screen-saver');
      win.moveTop();
    } catch (e) { logf('ensureTopmost failed:', e.message); }
  }

  function setGuideOpen(open) {
    guideOpen = !!open;
    if (!win || win.isDestroyed() || level === 0) return;
    try {
      if (guideOpen) {
        win.setAlwaysOnTop(true, 'floating');
      } else {
        ensureTopmost();
      }
    } catch (e) { logf('setGuideOpen failed:', e.message); }
  }

  function startTelemetry() {
    if (tickTimer || disposed || level === 0) return;
    tickCount = 0;
    sampleCpuAndRam();
    startNvidiaStream();
    startRtssReader();
    tickTimer = setInterval(() => {
      sampleCpuAndRam();
      pushToWindow();
      if (++tickCount % 4 === 0) ensureTopmost();
    }, 500);
    if (tickTimer.unref) tickTimer.unref();
  }

  function getTargetDisplayArea() {
    try {
      const { screen } = require('electron');
      const main = typeof getMainWindow === 'function' ? getMainWindow() : null;
      const validMain = main && !main.isDestroyed() && !(typeof main.isMinimized === 'function' && main.isMinimized());
      const display = validMain
        ? screen.getDisplayMatching(main.getBounds())
        : screen.getPrimaryDisplay();
      return display.bounds || display.workArea;
    } catch {
      return { x: 0, y: 0, width: 1920, height: 1080 };
    }
  }

  function repositionWindow() {
    if (!win || win.isDestroyed() || level === 0) return;
    const area = getTargetDisplayArea();
    const b = computeWindowBounds(area, level, position, 18);
    try {
      win.setBounds(b, false);
      ensureTopmost();
    } catch (e) { logf('repositionWindow failed:', e.message); }
  }

  async function ensureWindow() {
    if (disposed || level === 0) return;
    if (win && !win.isDestroyed()) {
      repositionWindow();
      pushToWindow();
      return;
    }
    try {
      const { BrowserWindow } = require('electron');
      const area = getTargetDisplayArea();
      const b = computeWindowBounds(area, level, position, 18);
      win = new BrowserWindow({
        x: b.x,
        y: b.y,
        width: b.width,
        height: b.height,
        frame: false,
        transparent: true,
        backgroundColor: '#00000000',
        resizable: false,
        movable: false,
        focusable: false,
        fullscreenable: false,
        skipTaskbar: true,
        hasShadow: false,
        show: false,
        webPreferences: {
          preload: path.join(__dirname, '../../preload-perf-overlay.js'),
          contextIsolation: true,
          sandbox: true,
          nodeIntegration: false,
          backgroundThrottling: false
        }
      });
      const current = win;
      current.setIgnoreMouseEvents(true);
      current.setAlwaysOnTop(true, 'screen-saver');
      if (typeof current.setVisibleOnAllWorkspaces === 'function') {
        try { current.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true }); } catch {}
      }
      current.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      current.webContents.on('will-navigate', e => e.preventDefault());
      current.webContents.on('render-process-gone', (_e, details) => {
        logf('overlay renderer gone:', details && details.reason);
        if (diagnostics) diagnostics.warn('overlay.renderer_gone', details || {});
      });
      current.webContents.once('did-finish-load', () => {
        if (!current.isDestroyed() && level > 0) pushToWindow();
      });
      current.on('closed', () => { if (win === current) win = null; });
      await current.loadFile(path.join(__dirname, '../../renderer/fork/overlay/perf-overlay.html'));
      if (current.isDestroyed() || level === 0) {
        if (!current.isDestroyed()) current.close();
        return;
      }
      current.showInactive();
      current.setAlwaysOnTop(true, 'screen-saver');
      current.moveTop();
      pushToWindow();
      if (diagnostics) diagnostics.info('overlay.window.shown', { level, position, bounds: b });
    } catch (e) {
      logf('overlay window creation failed:', e.message);
      if (diagnostics) diagnostics.error('overlay.window.error', e);
      if (win && !win.isDestroyed()) win.close();
      win = null;
    }
  }

  function closeWindow() {
    if (win && !win.isDestroyed()) {
      try { win.close(); } catch {}
    }
    win = null;
  }

  function getState() {
    const meta = LEVEL_META[level] || LEVEL_META[0];
    return {
      enabled: level > 0,
      level,
      levelKey: meta.key,
      levelLabel: meta.label,
      shortLabel: meta.shortLabel,
      position,
      positionLabel: POSITION_LABELS[position] || POSITION_LABELS['top-left'],
      opaqueBg,
      fpsSource
    };
  }

  function setOpaqueBg(v) {
    opaqueBg = !!v;
    pushToWindow();
    return getState();
  }

  function toggleBg() {
    return setOpaqueBg(!opaqueBg);
  }

  function setLevel(nextLevel) {
    const norm = normalizeLevel(nextLevel);
    level = norm;
    if (norm > 0) lastNonZeroLevel = norm;
    if (level === 0) {
      stopTelemetry();
      closeWindow();
    } else {
      startTelemetry();
      ensureWindow().catch(() => {});
    }
    return getState();
  }

  function toggle() {
    return setLevel(level > 0 ? 0 : (lastNonZeroLevel || 2));
  }

  function cycleLevel() {
    const next = (level + 1) % OVERLAY_LEVELS.length;
    return setLevel(next);
  }

  function setPosition(nextPos) {
    position = normalizePosition(nextPos);
    repositionWindow();
    pushToWindow();
    return getState();
  }

  function cyclePosition() {
    const idx = OVERLAY_POSITIONS.indexOf(position);
    return setPosition(OVERLAY_POSITIONS[(idx + 1) % OVERLAY_POSITIONS.length]);
  }

  function raise() {
    if (disposed || level === 0) return;
    if (!win || win.isDestroyed()) {
      ensureWindow().catch(() => {});
      return;
    }
    ensureTopmost();
  }

  function onGameStarted() {
    if (disposed || level === 0) return;
    raise();
    const t = setTimeout(() => { if (!disposed && level > 0) raise(); }, 1600);
    if (t.unref) t.unref();
  }

  function dispose() {
    disposed = true;
    stopTelemetry();
    closeWindow();
  }

  return {
    getState,
    setLevel,
    toggle,
    cycleLevel,
    setPosition,
    cyclePosition,
    setOpaqueBg,
    toggleBg,
    setGuideOpen,
    raise,
    onGameStarted,
    dispose,
    _internal: { buildSnapshot, LEVEL_META, POSITION_LABELS }
  };
}

module.exports = {
  createPerfOverlay,
  normalizeLevel,
  normalizePosition,
  parseNvidiaSmiLine,
  computeOnePercentLow,
  computeAvgFps,
  formatCpuName,
  computeWindowBounds,
  LEVEL_META,
  POSITION_LABELS,
  OVERLAY_POSITIONS
};
