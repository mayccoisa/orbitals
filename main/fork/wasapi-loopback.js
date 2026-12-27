'use strict';
// [FORK] Captura de áudio do sistema (WASAPI Loopback) no Windows para o gravador de vídeo e buffer de 30s.
// Compila um executável C# mínimo sob demanda com o csc.exe do .NET Framework (presente no Windows 10/11)
// e envia PCM estéreo s16le por named pipe para o FFmpeg, sem precisar de Stereo Mix nem driver extra.

const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile, spawn } = require('child_process');

const WASAPI_CS = `
using System;
using System.Diagnostics;
using System.IO;
using System.IO.Pipes;
using System.Runtime.InteropServices;
using System.Threading;

namespace OrbitalsAudio {
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
  internal class MMDeviceEnumeratorCom {}

  [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  internal interface IMMDeviceEnumerator {
    int EnumAudioEndpoints(int dataFlow, int stateMask, out IntPtr ppDevices);
    int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ppEndpoint);
  }

  [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  internal interface IMMDevice {
    int Activate(ref Guid iid, int dwClsCtx, IntPtr pActivationParams, [MarshalAs(UnmanagedType.IUnknown)] out object ppInterface);
  }

  [ComImport, Guid("1CB9AD4C-DBFA-4C32-B178-C2F568A703B2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  internal interface IAudioClient {
    int Initialize(int shareMode, int streamFlags, long hnsBufferDuration, long hnsPeriodicity, IntPtr pFormat, IntPtr audioSessionGuid);
    int GetBufferSize(out uint pNumBufferFrames);
    int GetStreamLatency(out long phnsLatency);
    int GetCurrentPadding(out uint pNumPaddingFrames);
    int IsFormatSupported(int shareMode, IntPtr pFormat, out IntPtr ppClosestMatch);
    int GetMixFormat(out IntPtr ppDeviceFormat);
    int GetDevicePeriod(out long phnsDefaultDevicePeriod, out long phnsMinimumDevicePeriod);
    int Start();
    int Stop();
    int Reset();
    int SetEventHandle(IntPtr eventHandle);
    int GetService(ref Guid riid, [MarshalAs(UnmanagedType.IUnknown)] out object ppv);
  }

  [ComImport, Guid("C8ADBD64-E71E-48A0-A4DE-185C395CD317"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  internal interface IAudioCaptureClient {
    int GetBuffer(out IntPtr ppData, out uint pNumFramesToRead, out uint pdwFlags, out ulong pu64DevicePosition, out ulong pu64QPCPosition);
    int ReleaseBuffer(uint numFramesRead);
    int GetNextPacketSize(out uint pNumFramesInNextPacket);
  }

  [ComImport, Guid("F294ACFC-3146-4483-A7BF-ADDCA7C260E2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  internal interface IAudioRenderClient {
    int GetBuffer(uint numFramesRequested, out IntPtr ppData);
    int ReleaseBuffer(uint numFramesWritten, uint dwFlags);
  }

  internal static class Program {
    private static readonly Guid IID_IAudioClient = new Guid("1CB9AD4C-DBFA-4C32-B178-C2F568A703B2");
    private static readonly Guid IID_IAudioCaptureClient = new Guid("C8ADBD64-E71E-48A0-A4DE-185C395CD317");
    private static readonly Guid IID_IAudioRenderClient = new Guid("F294ACFC-3146-4483-A7BF-ADDCA7C260E2");
    private static readonly Guid SUBTYPE_IEEE_FLOAT = new Guid("00000003-0000-0010-8000-00aa00389b71");
    private const int CLSCTX_ALL = 23;
    private const int AUDCLNT_SHAREMODE_SHARED = 0;
    private const int AUDCLNT_STREAMFLAGS_LOOPBACK = 0x00020000;
    private const uint AUDCLNT_BUFFERFLAGS_SILENT = 0x2;

    private static bool ParentAlive(int pid) {
      if (pid <= 0) return true;
      try { return !Process.GetProcessById(pid).HasExited; } catch { return false; }
    }

    [STAThread]
    public static int Main(string[] args) {
      if (args.Length < 1 || string.IsNullOrWhiteSpace(args[0])) return 2;
      string pipeName = args[0];
      int parentPid = 0;
      if (args.Length >= 2) int.TryParse(args[1], out parentPid);

      IntPtr fmtPtr = IntPtr.Zero;
      IAudioClient capAudio = null;
      IAudioClient silAudio = null;
      NamedPipeServerStream pipe = null;

      try {
        var enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumeratorCom());
        IMMDevice device;
        int hr = enumerator.GetDefaultAudioEndpoint(0, 0, out device);
        if (hr != 0 || device == null) { Console.Error.WriteLine("ERR:no-device:" + hr); return 3; }

        Guid iidAc = IID_IAudioClient;
        object objCap;
        hr = device.Activate(ref iidAc, CLSCTX_ALL, IntPtr.Zero, out objCap);
        if (hr != 0 || objCap == null) { Console.Error.WriteLine("ERR:activate-cap:" + hr); return 4; }
        capAudio = (IAudioClient)objCap;

        hr = capAudio.GetMixFormat(out fmtPtr);
        if (hr != 0 || fmtPtr == IntPtr.Zero) { Console.Error.WriteLine("ERR:mix-format:" + hr); return 5; }

        ushort formatTag = (ushort)Marshal.ReadInt16(fmtPtr, 0);
        ushort channels = (ushort)Marshal.ReadInt16(fmtPtr, 2);
        int sampleRate = Marshal.ReadInt32(fmtPtr, 4);
        ushort bitsPerSample = (ushort)Marshal.ReadInt16(fmtPtr, 14);
        bool isFloat = (formatTag == 3);
        if (formatTag == 0xFFFE) {
          byte[] subBytes = new byte[16];
          Marshal.Copy(IntPtr.Add(fmtPtr, 24), subBytes, 0, 16);
          Guid sub = new Guid(subBytes);
          isFloat = (sub == SUBTYPE_IEEE_FLOAT);
        }
        if (channels < 1 || sampleRate < 8000) { Console.Error.WriteLine("ERR:bad-format"); return 6; }

        long hnsBuf = 10000000; // 1s
        hr = capAudio.Initialize(AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_LOOPBACK, hnsBuf, 0, fmtPtr, IntPtr.Zero);
        if (hr != 0) { Console.Error.WriteLine("ERR:init-cap:" + hr); return 7; }

        Guid iidCap = IID_IAudioCaptureClient;
        object objCapClient;
        hr = capAudio.GetService(ref iidCap, out objCapClient);
        if (hr != 0 || objCapClient == null) { Console.Error.WriteLine("ERR:cap-service:" + hr); return 8; }
        var captureClient = (IAudioCaptureClient)objCapClient;

        // Render silencioso mantém o clock do WASAPI loopback ativo mesmo quando o jogo está mudo.
        try {
          object objSil;
          if (device.Activate(ref iidAc, CLSCTX_ALL, IntPtr.Zero, out objSil) == 0 && objSil != null) {
            silAudio = (IAudioClient)objSil;
            if (silAudio.Initialize(AUDCLNT_SHAREMODE_SHARED, 0, hnsBuf, 0, fmtPtr, IntPtr.Zero) == 0) {
              uint silFrames;
              silAudio.GetBufferSize(out silFrames);
              Guid iidRen = IID_IAudioRenderClient;
              object objRen;
              if (silAudio.GetService(ref iidRen, out objRen) == 0 && objRen != null) {
                var ren = (IAudioRenderClient)objRen;
                IntPtr silPtr;
                if (ren.GetBuffer(silFrames, out silPtr) == 0) {
                  ren.ReleaseBuffer(silFrames, AUDCLNT_BUFFERFLAGS_SILENT);
                }
                silAudio.Start();
              }
            }
          }
        } catch { /* fallback sem silêncio contínuo */ }

        pipe = new NamedPipeServerStream(pipeName, PipeDirection.Out, 1, PipeTransmissionMode.Byte, PipeOptions.Asynchronous, 65536, 65536);
        Console.WriteLine("READY:" + sampleRate + ":2");
        Console.Out.Flush();

        var wait = pipe.BeginWaitForConnection(null, null);
        if (!wait.AsyncWaitHandle.WaitOne(15000)) { Console.Error.WriteLine("ERR:pipe-timeout"); return 9; }
        pipe.EndWaitForConnection(wait);

        hr = capAudio.Start();
        if (hr != 0) { Console.Error.WriteLine("ERR:start-cap:" + hr); return 10; }

        byte[] outBuf = new byte[65536];
        float[] floatScratch = new float[16384];
        short[] shortScratch = new short[16384];
        int ticks = 0;

        while (pipe.IsConnected) {
          uint pktFrames;
          if (captureClient.GetNextPacketSize(out pktFrames) != 0) break;
          while (pktFrames > 0) {
            IntPtr dataPtr;
            uint numFrames;
            uint flags;
            ulong devPos, qpcPos;
            if (captureClient.GetBuffer(out dataPtr, out numFrames, out flags, out devPos, out qpcPos) != 0) { pktFrames = 0; break; }
            int outBytes = (int)numFrames * 4;
            if (outBuf.Length < outBytes) outBuf = new byte[outBytes];

            if ((flags & AUDCLNT_BUFFERFLAGS_SILENT) != 0 || dataPtr == IntPtr.Zero) {
              Array.Clear(outBuf, 0, outBytes);
            } else if (isFloat && bitsPerSample == 32) {
              int totalSamples = (int)numFrames * channels;
              if (floatScratch.Length < totalSamples) floatScratch = new float[totalSamples];
              Marshal.Copy(dataPtr, floatScratch, 0, totalSamples);
              int oi = 0;
              for (int f = 0; f < numFrames; f++) {
                int baseIdx = f * channels;
                float l = floatScratch[baseIdx];
                float r = channels > 1 ? floatScratch[baseIdx + 1] : l;
                int il = (int)Math.Round(Math.Max(-1.0f, Math.Min(1.0f, l)) * 32767.0f);
                int ir = (int)Math.Round(Math.Max(-1.0f, Math.Min(1.0f, r)) * 32767.0f);
                outBuf[oi++] = (byte)(il & 0xFF);
                outBuf[oi++] = (byte)((il >> 8) & 0xFF);
                outBuf[oi++] = (byte)(ir & 0xFF);
                outBuf[oi++] = (byte)((ir >> 8) & 0xFF);
              }
            } else if (!isFloat && bitsPerSample == 16) {
              int totalSamples = (int)numFrames * channels;
              if (shortScratch.Length < totalSamples) shortScratch = new short[totalSamples];
              Marshal.Copy(dataPtr, shortScratch, 0, totalSamples);
              int oi = 0;
              for (int f = 0; f < numFrames; f++) {
                int baseIdx = f * channels;
                short sl = shortScratch[baseIdx];
                short sr = channels > 1 ? shortScratch[baseIdx + 1] : sl;
                outBuf[oi++] = (byte)(sl & 0xFF);
                outBuf[oi++] = (byte)((sl >> 8) & 0xFF);
                outBuf[oi++] = (byte)(sr & 0xFF);
                outBuf[oi++] = (byte)((sr >> 8) & 0xFF);
              }
            } else {
              Array.Clear(outBuf, 0, outBytes);
            }

            captureClient.ReleaseBuffer(numFrames);
            pipe.Write(outBuf, 0, outBytes);
            if (captureClient.GetNextPacketSize(out pktFrames) != 0) break;
          }
          Thread.Sleep(8);
          if (++ticks >= 50) {
            ticks = 0;
            if (!ParentAlive(parentPid)) break;
          }
        }
        return 0;
      } catch (IOException) {
        return 0; // pipe fechado pelo ffmpeg ao encerrar a gravação
      } catch (Exception ex) {
        Console.Error.WriteLine("ERR:" + ex.Message);
        return 1;
      } finally {
        try { if (capAudio != null) capAudio.Stop(); } catch {}
        try { if (silAudio != null) silAudio.Stop(); } catch {}
        try { if (pipe != null) pipe.Dispose(); } catch {}
        if (fmtPtr != IntPtr.Zero) Marshal.FreeCoTaskMem(fmtPtr);
      }
    }
  }
}
`;

let buildPromise = null;

async function findCscExe() {
  const winDir = process.env.WINDIR || process.env.SystemRoot || 'C:\\Windows';
  const candidates = [
    path.join(winDir, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'),
    path.join(winDir, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe')
  ];
  for (const c of candidates) {
    if (await fsp.access(c).then(() => true, () => false)) return c;
  }
  return '';
}

async function ensureWasapiHelper(binDir) {
  if (process.platform !== 'win32') return '';
  const dir = binDir || path.join(os.tmpdir(), 'orbitals-bin');
  const hash = crypto.createHash('sha256').update(WASAPI_CS).digest('hex').slice(0, 12);
  const exe = path.join(dir, `wasapi-loopback-${hash}.exe`);
  if (await fsp.access(exe).then(() => true, () => false)) return exe;
  if (buildPromise) return buildPromise;

  buildPromise = (async () => {
    const csc = await findCscExe();
    if (!csc) throw new Error('csc.exe não encontrado');
    await fsp.mkdir(dir, { recursive: true });
    for (const n of await fsp.readdir(dir)) {
      if (/^wasapi-loopback-.*\.(exe|cs)$/.test(n)) {
        await fsp.rm(path.join(dir, n), { force: true }).catch(() => { /* versão anterior ainda em uso */ });
      }
    }
    const cs = exe.replace(/\.exe$/, '.cs');
    const tmpExe = exe.replace(/\.exe$/, '.novo.exe');
    await fsp.writeFile(cs, '\ufeff' + WASAPI_CS, 'utf8');
    await new Promise((resolve, reject) => {
      execFile(
        csc,
        ['/nologo', '/target:exe', '/platform:x64', '/optimize+', `/out:${tmpExe}`, cs],
        { windowsHide: true, timeout: 30000 },
        (err, stdout) => {
          if (err) reject(new Error(String(stdout || err.message).slice(0, 300)));
          else resolve();
        }
      );
    });
    await fsp.rename(tmpExe, exe);
    await fsp.rm(cs, { force: true }).catch(() => { /* limpeza opcional do .cs */ });
    return exe;
  })().finally(() => {
    buildPromise = null;
  });

  return buildPromise;
}

async function startWasapiLoopback({ binDir, log = () => {} } = {}) {
  if (process.platform !== 'win32') return null;
  let exe = '';
  try {
    exe = await ensureWasapiHelper(binDir);
  } catch (e) {
    log('[fork:wasapi] compilação falhou:', e.message);
    return null;
  }
  if (!exe) return null;

  const pipeName = `orbitals-wasapi-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const child = spawn(exe, [pipeName, String(process.pid)], {
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  const ready = await new Promise(resolve => {
    let buf = '';
    let errBuf = '';
    let settled = false;
    const finish = val => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(val);
    };
    const timer = setTimeout(() => {
      try { child.kill(); } catch (e) { log('[fork:wasapi] kill timeout:', e.message); }
      finish(null);
    }, 5000);
    if (timer.unref) timer.unref();

    child.stdout.on('data', d => {
      buf += d.toString('utf8');
      const m = /READY:(\d+):(\d+)/.exec(buf);
      if (m) finish({ sampleRate: Number(m[1]), channels: Number(m[2]) });
    });
    child.stderr.on('data', d => { errBuf = (errBuf + d.toString('utf8')).slice(-300); });
    child.once('exit', code => {
      if (!settled) {
        log('[fork:wasapi] encerrou antes de ficar pronto:', code, errBuf.trim());
        finish(null);
      }
    });
    child.once('error', err => {
      log('[fork:wasapi] erro ao iniciar:', err.message);
      finish(null);
    });
  });

  if (!ready) return null;

  let stopped = false;
  let exited = false;
  child.once('exit', () => { exited = true; });
  const stop = () => {
    if (stopped) return Promise.resolve();
    stopped = true;
    if (exited || child.exitCode !== null) return Promise.resolve();
    return new Promise(resolve => {
      let done = false;
      const finish = () => { if (!done) { done = true; clearTimeout(t); resolve(); } };
      const t = setTimeout(finish, 800);
      if (t.unref) t.unref();
      child.once('exit', finish);
      try { child.kill(); } catch (e) { log('[fork:wasapi] stop:', e.message); finish(); }
    });
  };

  return {
    pipePath: `\\\\.\\pipe\\${pipeName}`,
    sampleRate: ready.sampleRate,
    channels: ready.channels,
    pid: child.pid,
    stop
  };
}

module.exports = { ensureWasapiHelper, startWasapiLoopback };
