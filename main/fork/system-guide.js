'use strict';
// [FORK] Native Windows System Guide Controller (Xbox Full Screen Experience style)
// Persistent PowerShell + cached C# DLL daemon for zero-lag Master Volume, Mute, Mic Mute,
// Audio Output Switching (CoreAudio + IPolicyConfig), Bluetooth Radio & Device Connect/Disconnect/Scan
// (WinRT Radios + Bluetooth + IKsControl KSPROPERTY_ONESHOT_RECONNECT + BluetoothApis),
// Wi-Fi / Airplane Mode, FPS Overlay Hotkey (Ctrl+O with hardware scan codes), Touch Keyboard,
// and Live CPU / RAM / NVIDIA GPU / Disk telemetry.

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

// F13: M1/M2 do ROG Ally. O Armoury Crate pode mandar F13; com esta opção, o próprio Orbitals grava F18/F17 no controle
// (main/fork/ally-controller.js) e setAllyKeys registra as duas
// Com quais teclas do Guia o M1 e o M2 do Ally abrem o Guia. A regra mora SÓ aqui (skill ally-botoes).
// Ctrl+Shift+G é o atalho que o Armoury Crate manda pelo M1 no Ally do dono: com só F13 aqui, a nightling.3 saiu muda.
function usaBotoesDoAlly(hotkey) { return ['F13', 'Ctrl+Shift+G'].includes(normalizeGuideHotkey(hotkey)); }
const GUIDE_HOTKEY_PRESETS = ['Alt+G', 'Ctrl+Shift+G', 'Ctrl+Alt+G', 'F9', 'F13', 'off'];
const GUIDE_PAD_PRESETS = ['r3', 'l3', 'back', 'start+back', 'lb+rb', 'off'];
const GUIDE_PAD_MASKS = { r3: 0x0080, l3: 0x0040, back: 0x0020, 'start+back': 0x0030, 'lb+rb': 0x0300, off: 0 };
function normalizeGuidePadHold(raw) {
  const s = String(raw || '').trim().toLowerCase();
  return GUIDE_PAD_PRESETS.includes(s) ? s : 'r3';
}
function guidePadMask(raw) { return GUIDE_PAD_MASKS[normalizeGuidePadHold(raw)] || 0; }
// [FORK] holdR3ToOpen (interruptor dos dois modos) traduzido para guidePadHold, a chave que o ajudante lê
function applyHoldR3(cur, patch) {
  if (!patch || typeof patch !== 'object' || !Object.prototype.hasOwnProperty.call(patch, 'holdR3ToOpen')) return patch;
  const { holdR3ToOpen, ...rest } = patch;
  if (Object.prototype.hasOwnProperty.call(rest, 'guidePadHold')) return rest; // a escolha explícita do botão vence
  const now = normalizeGuidePadHold(cur && cur.guidePadHold);
  return { ...rest, guidePadHold: holdR3ToOpen === false ? 'off' : (now === 'off' ? 'r3' : now) };
}

function normalizeGuideHotkey(raw) {
  if (raw === undefined || raw === null) return 'Alt+G';
  const s = String(raw).trim();
  const low = s.toLowerCase();
  if (!s || low === 'off' || low === 'none' || low === 'disabled') return 'off';
  const preset = GUIDE_HOTKEY_PRESETS.find(p => p.toLowerCase() === low);
  if (preset) return preset;
  const parts = s.split('+').map(x => x.trim()).filter(Boolean);
  if (!parts.length || parts.length > 4) return 'Alt+G';
  const key = parts.pop().toUpperCase();
  if (!/^(?:[A-Z0-9]|F(?:[1-9]|1[0-9]|2[0-4]))$/.test(key)) return 'Alt+G';
  const normMod = m => {
    const ml = m.toLowerCase();
    if (ml === 'ctrl' || ml === 'control' || ml === 'commandorcontrol' || ml === 'cmdorctrl') return 'Ctrl';
    if (ml === 'alt') return 'Alt';
    if (ml === 'shift') return 'Shift';
    return null;
  };
  const mods = [];
  for (const p of parts) {
    const nm = normMod(p);
    if (!nm) return 'Alt+G';
    if (!mods.includes(nm)) mods.push(nm);
  }
  if (!mods.length && !/^F(?:[1-9]|1[0-9]|2[0-4])$/.test(key)) return 'Alt+G';
  return [...mods, key].join('+');
}

function toElectronAccelerator(hotkey) {
  const norm = normalizeGuideHotkey(hotkey);
  if (norm === 'off') return '';
  return norm.split('+').map(p => (p === 'Ctrl' ? 'CommandOrControl' : p)).join('+');
}

const DEFAULT_CONFIG = {
  fpsHotkey: 'ctrl+o',
  fpsOverlayPosition: 'top-left',
  guideHotkey: 'Alt+G',
  autoPauseOnGuide: true,
  gamepadCursor: false,
  // [FORK] Guide from the controller without a Guide button (ROG Ally, Legion Go): 'r3' = hold R3 alone ~0.8 s; 'off'
  guidePadHold: 'r3',
  compactMode: true
};

// C# 5 compatible native bridge (compiled once to data/guide/sysguide-<hash>.dll)
const CS_SOURCE = `
using System;
using System.Text;
using System.Diagnostics;
using System.Collections.Generic;
using System.Runtime.InteropServices;

[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IAudioEndpointVolume {
  int RegisterControlChangeNotify(IntPtr pNotify);
  int UnregisterControlChangeNotify(IntPtr pNotify);
  int GetChannelCount(out uint pnChannelCount);
  int SetMasterVolumeLevel(float fLevelDB, ref Guid pguidEventContext);
  int SetMasterVolumeLevelScalar(float fLevel, ref Guid pguidEventContext);
  int GetMasterVolumeLevel(out float pfLevelDB);
  int GetMasterVolumeLevelScalar(out float pfLevel);
  int SetChannelVolumeLevel(uint nChannel, float fLevelDB, ref Guid pguidEventContext);
  int SetChannelVolumeLevelScalar(uint nChannel, float fLevel, ref Guid pguidEventContext);
  int GetChannelVolumeLevel(uint nChannel, out float pfLevelDB);
  int GetChannelVolumeLevelScalar(uint nChannel, out float pfLevel);
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, ref Guid pguidEventContext);
  int GetMute(out bool pbMute);
}

[Guid("28F54685-06FD-11D2-B27A-00A0C9223196"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IKsControl {
  int KsProperty(ref KSPROPERTY Property, uint PropertyLength, IntPtr PropertyData, uint DataLength, out uint BytesReturned);
  int KsMethod(IntPtr Method, uint MethodLength, IntPtr MethodData, uint DataLength, out uint BytesReturned);
  int KsEvent(IntPtr Event, uint EventLength, IntPtr EventData, uint DataLength, out uint BytesReturned);
}

[StructLayout(LayoutKind.Sequential)]
public struct KSPROPERTY {
  public Guid Set;
  public uint Id;
  public uint Flags;
}

[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IMMDevice {
  int Activate(ref Guid iid, int dwClsCtx, IntPtr pActivationParams, [MarshalAs(UnmanagedType.IUnknown)] out object ppInterface);
  int OpenPropertyStore(int stgmAccess, out IPropertyStore ppProperties);
  int GetId([MarshalAs(UnmanagedType.LPWStr)] out string ppstrId);
  int GetState(out int pdwState);
}

[Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IMMDeviceCollection {
  int GetCount(out uint pcDevices);
  int Item(uint nDevice, out IMMDevice ppDevice);
}

[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IMMDeviceEnumerator {
  int EnumAudioEndpoints(int dataFlow, int dwStateMask, out IMMDeviceCollection ppDevices);
  int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ppEndpoint);
  int GetDevice([MarshalAs(UnmanagedType.LPWStr)] string pwstrId, out IMMDevice ppDevice);
}

[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
public class MMDeviceEnumeratorComObject { }

[Guid("2A07407E-6497-4A18-9787-32F79BD0D98F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IDeviceTopology {
  int GetConnectorCount(out uint pCount);
  int GetConnector(uint nIndex, out IConnector ppConnector);
  int GetSubunitCount(out uint pCount);
  int GetSubunit(uint nIndex, out IntPtr ppSubunit);
  int GetPartById(uint nId, out IntPtr ppPart);
  int GetDeviceId([MarshalAs(UnmanagedType.LPWStr)] out string ppwstrDeviceId);
}

[Guid("9C2C4058-23F5-41DE-877A-DF3AF236A09E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IConnector {
  int GetType(out int pType);
  int GetDataFlow(out int pFlow);
  int ConnectTo(IConnector pConnectTo);
  int Disconnect();
  int IsConnected(out bool pbConnected);
  int GetConnectedTo(out IConnector ppConTo);
}

[Guid("AE2DE0E4-5BCA-4F2D-AA46-5D13F8FDB3A9"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IPart {
  int GetName([MarshalAs(UnmanagedType.LPWStr)] out string ppwstrName);
  int GetLocalId(out uint pnId);
  int GetGlobalId([MarshalAs(UnmanagedType.LPWStr)] out string ppwstrGlobalId);
  int GetPartType(out int pPartType);
  int GetSubType(out Guid pSubType);
  int GetControlInterfaceCount(out uint pCount);
  int GetControlInterface(uint nIndex, out IntPtr ppInterfaceDesc);
  int EnumPartsIncoming(out IntPtr ppParts);
  int EnumPartsOutgoing(out IntPtr ppParts);
  int GetTopologyObject(out IDeviceTopology ppTopology);
  int Activate(uint dwClsCtx, ref Guid refiid, [MarshalAs(UnmanagedType.IUnknown)] out object ppvObject);
}

[Guid("f8679f50-850a-41cf-9c72-430f290290c8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IPolicyConfig {
  int GetMixFormat([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName, IntPtr ppFormat);
  int GetDeviceFormat([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName, int bDefault, IntPtr ppFormat);
  int ResetDeviceFormat([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName);
  int SetDeviceFormat([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName, IntPtr pEndpointFormat, IntPtr mixFormat);
  int GetProcessingPeriod([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName, int bDefault, IntPtr pmftDefaultPeriod, IntPtr pmftMinimumPeriod);
  int SetProcessingPeriod([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName, IntPtr pmftPeriod);
  int GetShareMode([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName, IntPtr pMode);
  int SetShareMode([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName, IntPtr mode);
  int GetPropertyValue([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName, int bFxStore, IntPtr key, IntPtr pv);
  int SetPropertyValue([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName, int bFxStore, IntPtr key, IntPtr pv);
  int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName, int role);
  int SetEndpointVisibility([MarshalAs(UnmanagedType.LPWStr)] string pszDeviceName, int bVisible);
}

[ComImport, Guid("870af99c-171d-4f9e-af0d-e63df40c2bc9")]
public class PolicyConfigClientComObject { }

[StructLayout(LayoutKind.Sequential)]
public struct PROPERTYKEY {
  public Guid fmtid;
  public uint pid;
  public PROPERTYKEY(Guid f, uint p) { fmtid = f; pid = p; }
}

[StructLayout(LayoutKind.Explicit)]
public struct PROPVARIANT {
  [FieldOffset(0)] public ushort vt;
  [FieldOffset(8)] public IntPtr pszVal;
}

[Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IPropertyStore {
  int GetCount(out uint cProps);
  int GetAt(uint iProp, out PROPERTYKEY pkey);
  int GetValue(ref PROPERTYKEY key, out PROPVARIANT pv);
}

[Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IAudioSessionManager2 {
  int GetAudioSessionControl(IntPtr AudioSessionGuid, uint StreamFlags, out IntPtr SessionControl);
  int GetSimpleAudioVolume(IntPtr AudioSessionGuid, uint StreamFlags, out IntPtr AudioVolume);
  int GetSessionEnumerator(out IAudioSessionEnumerator SessionEnum);
  int RegisterSessionNotification(IntPtr SessionNotification);
  int UnregisterSessionNotification(IntPtr SessionNotification);
  int RegisterDuckNotification(string sessionID, IntPtr duckNotification);
  int UnregisterDuckNotification(IntPtr duckNotification);
}

[Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IAudioSessionEnumerator {
  int GetCount(out int SessionCount);
  int GetSession(int SessionCount, out IAudioSessionControl Session);
}

[Guid("F4B1A599-7266-4319-A8CA-E70ACB11E8CD"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IAudioSessionControl {
  int GetState(out int pRetVal);
  int GetDisplayName([MarshalAs(UnmanagedType.LPWStr)] out string pRetVal);
  int SetDisplayName([MarshalAs(UnmanagedType.LPWStr)] string Value, ref Guid EventContext);
  int GetIconPath([MarshalAs(UnmanagedType.LPWStr)] out string pRetVal);
  int SetIconPath([MarshalAs(UnmanagedType.LPWStr)] string Value, ref Guid EventContext);
  int GetGroupingParam(out Guid pRetVal);
  int SetGroupingParam(ref Guid Override, ref Guid EventContext);
  int RegisterAudioSessionNotification(IntPtr NewNotifications);
  int UnregisterAudioSessionNotification(IntPtr NewNotifications);
}

[Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IAudioSessionControl2 {
  int GetState(out int pRetVal);
  int GetDisplayName([MarshalAs(UnmanagedType.LPWStr)] out string pRetVal);
  int SetDisplayName([MarshalAs(UnmanagedType.LPWStr)] string Value, ref Guid EventContext);
  int GetIconPath([MarshalAs(UnmanagedType.LPWStr)] out string pRetVal);
  int SetIconPath([MarshalAs(UnmanagedType.LPWStr)] string Value, ref Guid EventContext);
  int GetGroupingParam(out Guid pRetVal);
  int SetGroupingParam(ref Guid Override, ref Guid EventContext);
  int RegisterAudioSessionNotification(IntPtr NewNotifications);
  int UnregisterAudioSessionNotification(IntPtr NewNotifications);
  int GetSessionIdentifier([MarshalAs(UnmanagedType.LPWStr)] out string pRetVal);
  int GetSessionInstanceIdentifier([MarshalAs(UnmanagedType.LPWStr)] out string pRetVal);
  int GetProcessId(out uint pRetVal);
  int IsSystemSoundsSession();
  int SetDuckingPreference(bool optOut);
}

[Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ISimpleAudioVolume {
  int SetMasterVolume(float fLevel, ref Guid EventContext);
  int GetMasterVolume(out float pfLevel);
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, ref Guid EventContext);
  int GetMute(out bool pbMute);
}

[ComImport, Guid("4ce576fa-83dc-4F88-951c-9d0782b4e376")]
public class UIHostNoLaunchComObject { }

[Guid("37c994e7-432b-4834-a2f7-dce1f13b834b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ITipInvocation {
  void Toggle(IntPtr hwnd);
}

public static class SysGuideNative {
  [DllImport("user32.dll")] static extern IntPtr GetDesktopWindow();
  [DllImport("ole32.dll")] static extern int PropVariantClear(ref PROPVARIANT pvar);
  [DllImport("user32.dll")] static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);
  [DllImport("user32.dll")] static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
  [DllImport("user32.dll")] static extern uint MapVirtualKey(uint uCode, uint uMapType);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool GlobalMemoryStatusEx(ref MEMORYSTATUSEX lpBuffer);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetSystemTimes(out FILETIME idle, out FILETIME kernel, out FILETIME user);
  [DllImport("BluetoothApis.dll", SetLastError = true)] static extern uint BluetoothFindFirstRadio(ref BLUETOOTH_FIND_RADIO_PARAMS pbtfrp, out IntPtr phRadio);
  [DllImport("BluetoothApis.dll", SetLastError = true)] static extern bool BluetoothFindRadioClose(IntPtr hFind);
  [DllImport("BluetoothApis.dll", SetLastError = true)] static extern IntPtr BluetoothFindFirstDevice(ref BLUETOOTH_DEVICE_SEARCH_PARAMS pbtsp, ref BLUETOOTH_DEVICE_INFO pbtdi);
  [DllImport("BluetoothApis.dll", SetLastError = true)] static extern bool BluetoothFindNextDevice(IntPtr hFind, ref BLUETOOTH_DEVICE_INFO pbtdi);
  [DllImport("BluetoothApis.dll", SetLastError = true)] static extern bool BluetoothFindDeviceClose(IntPtr hFind);
  [DllImport("BluetoothApis.dll", SetLastError = true)] static extern uint BluetoothGetDeviceInfo(IntPtr hRadio, ref BLUETOOTH_DEVICE_INFO pbtdi);
  [DllImport("BluetoothApis.dll", SetLastError = true)] static extern uint BluetoothSetServiceState(IntPtr hRadio, ref BLUETOOTH_DEVICE_INFO pbtdi, ref Guid pGuidService, uint dwServiceFlags);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool CloseHandle(IntPtr hObject);

  [StructLayout(LayoutKind.Sequential)]
  struct BLUETOOTH_FIND_RADIO_PARAMS { public uint dwSize; }

  [StructLayout(LayoutKind.Sequential)]
  struct BLUETOOTH_DEVICE_SEARCH_PARAMS {
    public uint dwSize;
    [MarshalAs(UnmanagedType.Bool)] public bool fReturnAuthenticated;
    [MarshalAs(UnmanagedType.Bool)] public bool fReturnRemembered;
    [MarshalAs(UnmanagedType.Bool)] public bool fReturnUnknown;
    [MarshalAs(UnmanagedType.Bool)] public bool fReturnConnected;
    [MarshalAs(UnmanagedType.Bool)] public bool fIssueInquiry;
    public byte cTimeoutMultiplier;
    public IntPtr hRadio;
  }

  [StructLayout(LayoutKind.Sequential)]
  struct SYSTEMTIME { public ushort Year, Month, DayOfWeek, Day, Hour, Minute, Second, Milliseconds; }

  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct BLUETOOTH_DEVICE_INFO {
    public uint dwSize;
    public ulong Address;
    public uint ulClassofDevice;
    [MarshalAs(UnmanagedType.Bool)] public bool fConnected;
    [MarshalAs(UnmanagedType.Bool)] public bool fRemembered;
    [MarshalAs(UnmanagedType.Bool)] public bool fAuthenticated;
    public SYSTEMTIME stLastSeen;
    public SYSTEMTIME stLastUsed;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 248)] public string szName;
  }

  [StructLayout(LayoutKind.Sequential)]
  struct FILETIME { public uint dwLowDateTime; public uint dwHighDateTime; }

  [StructLayout(LayoutKind.Sequential)]
  struct MEMORYSTATUSEX {
    public uint dwLength;
    public uint dwMemoryLoad;
    public ulong ullTotalPhys;
    public ulong ullAvailPhys;
    public ulong ullTotalPageFile;
    public ulong ullAvailPageFile;
    public ulong ullTotalVirtual;
    public ulong ullAvailVirtual;
    public ulong ullAvailExtendedVirtual;
  }

  [StructLayout(LayoutKind.Sequential)]
  struct INPUT {
    public uint type;
    public INPUTUNION U;
  }

  [StructLayout(LayoutKind.Explicit)]
  struct INPUTUNION {
    [FieldOffset(0)] public KEYBDINPUT ki;
    [FieldOffset(0)] public MOUSEINPUT mi;
  }

  [StructLayout(LayoutKind.Sequential)]
  struct MOUSEINPUT {
    public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo;
  }

  [StructLayout(LayoutKind.Sequential)]
  struct KEYBDINPUT {
    public ushort wVk;
    public ushort wScan;
    public uint dwFlags;
    public uint time;
    public IntPtr dwExtraInfo;
  }

  static ulong FtToU64(FILETIME ft) { return ((ulong)ft.dwHighDateTime << 32) | ft.dwLowDateTime; }
  static ulong prevIdle = 0, prevTotal = 0;

  public static bool ToggleTouchKeyboard() {
    try {
      var tip = (ITipInvocation)new UIHostNoLaunchComObject();
      tip.Toggle(GetDesktopWindow());
      Marshal.ReleaseComObject(tip);
      return true;
    } catch {
      return false;
    }
  }

  public static int GetCpuPercent() {
    FILETIME idleFt, kernFt, userFt;
    if (!GetSystemTimes(out idleFt, out kernFt, out userFt)) return 0;
    ulong idle = FtToU64(idleFt);
    ulong total = FtToU64(kernFt) + FtToU64(userFt);
    if (prevTotal == 0) {
      prevIdle = idle; prevTotal = total;
      System.Threading.Thread.Sleep(60);
      if (!GetSystemTimes(out idleFt, out kernFt, out userFt)) return 0;
      idle = FtToU64(idleFt); total = FtToU64(kernFt) + FtToU64(userFt);
    }
    ulong dIdle = idle - prevIdle;
    ulong dTotal = total - prevTotal;
    prevIdle = idle; prevTotal = total;
    if (dTotal == 0) return 0;
    int busy = (int)Math.Round((1.0 - ((double)dIdle / (double)dTotal)) * 100.0);
    if (busy < 0) busy = 0; if (busy > 100) busy = 100;
    return busy;
  }

  public static ulong[] GetMemBytes() {
    MEMORYSTATUSEX m = new MEMORYSTATUSEX();
    m.dwLength = (uint)Marshal.SizeOf(typeof(MEMORYSTATUSEX));
    if (!GlobalMemoryStatusEx(ref m)) return new ulong[] { 0, 0, 0 };
    return new ulong[] { m.ullTotalPhys - m.ullAvailPhys, m.ullTotalPhys, m.dwMemoryLoad };
  }

  static string ReadProp(IMMDevice dev, Guid fmt, uint pid) {
    IPropertyStore store;
    if (dev.OpenPropertyStore(0, out store) != 0 || store == null) return "";
    PROPERTYKEY pk = new PROPERTYKEY(fmt, pid);
    PROPVARIANT pv;
    if (store.GetValue(ref pk, out pv) != 0) return "";
    string s = pv.vt == 31 && pv.pszVal != IntPtr.Zero ? Marshal.PtrToStringUni(pv.pszVal) : "";
    PropVariantClear(ref pv);
    return s ?? "";
  }

  public static string GetFriendlyName(IMMDevice dev) {
    return ReadProp(dev, new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"), 14);
  }

  public static int GetMasterVolume(out bool muted, out string outId, out string outName, out bool hasMic, out bool micMuted, out string micName) {
    muted = false; outId = ""; outName = ""; hasMic = false; micMuted = false; micName = "";
    float vol = 0f;
    try {
      IMMDeviceEnumerator en = (IMMDeviceEnumerator)new MMDeviceEnumeratorComObject();
      IMMDevice defOut;
      if (en.GetDefaultAudioEndpoint(0, 1, out defOut) == 0 && defOut != null) {
        defOut.GetId(out outId);
        outName = GetFriendlyName(defOut);
        Guid iid = typeof(IAudioEndpointVolume).GUID;
        object o;
        if (defOut.Activate(ref iid, 23, IntPtr.Zero, out o) == 0 && o != null) {
          IAudioEndpointVolume ep = (IAudioEndpointVolume)o;
          ep.GetMasterVolumeLevelScalar(out vol);
          ep.GetMute(out muted);
        }
      }
      IMMDevice defMic;
      if (en.GetDefaultAudioEndpoint(1, 2, out defMic) == 0 && defMic != null) {
        hasMic = true;
        micName = GetFriendlyName(defMic);
        Guid iid2 = typeof(IAudioEndpointVolume).GUID;
        object o2;
        if (defMic.Activate(ref iid2, 23, IntPtr.Zero, out o2) == 0 && o2 != null) {
          IAudioEndpointVolume ep2 = (IAudioEndpointVolume)o2;
          ep2.GetMute(out micMuted);
        }
      }
    } catch { }
    return (int)Math.Round(vol * 100f);
  }

  public static List<string[]> ListOutputs(string activeId) {
    List<string[]> list = new List<string[]>();
    try {
      IMMDeviceEnumerator en = (IMMDeviceEnumerator)new MMDeviceEnumeratorComObject();
      IMMDeviceCollection col;
      if (en.EnumAudioEndpoints(0, 1, out col) == 0 && col != null) {
        uint n; col.GetCount(out n);
        for (uint i = 0; i < n; i++) {
          IMMDevice d;
          if (col.Item(i, out d) == 0 && d != null) {
            string id; d.GetId(out id);
            string nm = GetFriendlyName(d);
            list.Add(new string[] { id ?? "", nm ?? "Saída de áudio", (id == activeId) ? "1" : "0" });
          }
        }
      }
    } catch { }
    return list;
  }

  public static bool SetMasterVolume(int pct) {
    if (pct < 0) pct = 0; if (pct > 100) pct = 100;
    try {
      IMMDeviceEnumerator en = (IMMDeviceEnumerator)new MMDeviceEnumeratorComObject();
      IMMDevice defOut;
      if (en.GetDefaultAudioEndpoint(0, 1, out defOut) != 0 || defOut == null) return false;
      Guid iid = typeof(IAudioEndpointVolume).GUID;
      object o;
      if (defOut.Activate(ref iid, 23, IntPtr.Zero, out o) != 0 || o == null) return false;
      IAudioEndpointVolume ep = (IAudioEndpointVolume)o;
      Guid ctx = Guid.Empty;
      ep.SetMasterVolumeLevelScalar((float)pct / 100f, ref ctx);
      if (pct > 0) ep.SetMute(false, ref ctx);
      return true;
    } catch { return false; }
  }

  public static bool SetMute(bool mute, bool isMic) {
    try {
      IMMDeviceEnumerator en = (IMMDeviceEnumerator)new MMDeviceEnumeratorComObject();
      IMMDevice dev;
      int flow = isMic ? 1 : 0;
      int role = isMic ? 2 : 1;
      if (en.GetDefaultAudioEndpoint(flow, role, out dev) != 0 || dev == null) return false;
      Guid iid = typeof(IAudioEndpointVolume).GUID;
      object o;
      if (dev.Activate(ref iid, 23, IntPtr.Zero, out o) != 0 || o == null) return false;
      IAudioEndpointVolume ep = (IAudioEndpointVolume)o;
      Guid ctx = Guid.Empty;
      ep.SetMute(mute, ref ctx);
      return true;
    } catch { return false; }
  }

  public static bool SetDefaultOutput(string deviceId) {
    if (string.IsNullOrEmpty(deviceId)) return false;
    try {
      IPolicyConfig pc = (IPolicyConfig)new PolicyConfigClientComObject();
      pc.SetDefaultEndpoint(deviceId, 0);
      pc.SetDefaultEndpoint(deviceId, 1);
      pc.SetDefaultEndpoint(deviceId, 2);
      return true;
    } catch { return false; }
  }

  static string FriendlyProcName(int pid, string displayName) {
    if (!string.IsNullOrEmpty(displayName) && !displayName.StartsWith("@") && !displayName.StartsWith("%")) {
      return displayName.Trim();
    }
    try {
      Process p = Process.GetProcessById(pid);
      if (p != null) {
        string pn = (p.ProcessName ?? "").Trim();
        if (pn.Length > 0) {
          string low = pn.ToLowerInvariant();
          if (low == "spotify") return "Spotify";
          if (low == "chrome") return "Google Chrome";
          if (low == "msedge") return "Microsoft Edge";
          if (low == "firefox") return "Firefox";
          if (low == "brave") return "Brave";
          if (low == "opera") return "Opera";
          if (low == "discord" || low == "discordptb" || low == "discordcanary") return "Discord";
          if (low == "vlc") return "VLC";
          if (low == "steamwebhelper") return "Steam";
          return char.ToUpperInvariant(pn[0]) + (pn.Length > 1 ? pn.Substring(1) : "");
        }
      }
    } catch { }
    return "App #" + pid;
  }

  public static List<string[]> ListAudioSessions() {
    List<string[]> list = new List<string[]>();
    Dictionary<int, int> seenPid = new Dictionary<int, int>();
    try {
      IMMDeviceEnumerator en = (IMMDeviceEnumerator)new MMDeviceEnumeratorComObject();
      IMMDevice defOut;
      if (en.GetDefaultAudioEndpoint(0, 1, out defOut) != 0 || defOut == null) return list;
      Guid iidMgr = typeof(IAudioSessionManager2).GUID;
      object oMgr;
      if (defOut.Activate(ref iidMgr, 23, IntPtr.Zero, out oMgr) != 0 || oMgr == null) return list;
      IAudioSessionManager2 mgr = (IAudioSessionManager2)oMgr;
      IAudioSessionEnumerator sEnum;
      if (mgr.GetSessionEnumerator(out sEnum) != 0 || sEnum == null) return list;
      int count;
      if (sEnum.GetCount(out count) != 0) return list;
      for (int i = 0; i < count; i++) {
        IAudioSessionControl ctrl;
        if (sEnum.GetSession(i, out ctrl) != 0 || ctrl == null) continue;
        int state = 0;
        ctrl.GetState(out state);
        if (state == 2) continue; // Expired
        IAudioSessionControl2 ctrl2 = ctrl as IAudioSessionControl2;
        if (ctrl2 == null) continue;
        if (ctrl2.IsSystemSoundsSession() == 0) continue;
        uint upid = 0;
        ctrl2.GetProcessId(out upid);
        int pid = (int)upid;
        if (pid <= 0) continue;
        ISimpleAudioVolume sav = ctrl as ISimpleAudioVolume;
        if (sav == null) continue;
        float vol = 1f;
        bool muted = false;
        sav.GetMasterVolume(out vol);
        sav.GetMute(out muted);
        int pct = (int)Math.Round(vol * 100f);
        if (pct < 0) pct = 0; if (pct > 100) pct = 100;
        string dname = "";
        try { ctrl.GetDisplayName(out dname); } catch { }
        string name = FriendlyProcName(pid, dname);
        if (seenPid.ContainsKey(pid)) {
          int idx = seenPid[pid];
          if (state == 1) list[idx][4] = "1";
          continue;
        }
        seenPid[pid] = list.Count;
        list.Add(new string[] {
          pid.ToString(),
          name,
          pct.ToString(),
          muted ? "1" : "0",
          state == 1 ? "1" : "0"
        });
      }
    } catch { }
    return list;
  }

  public static bool SetAppVolume(int pid, int pct) {
    if (pid <= 0) return false;
    if (pct < 0) pct = 0; if (pct > 100) pct = 100;
    bool ok = false;
    try {
      IMMDeviceEnumerator en = (IMMDeviceEnumerator)new MMDeviceEnumeratorComObject();
      IMMDevice defOut;
      if (en.GetDefaultAudioEndpoint(0, 1, out defOut) != 0 || defOut == null) return false;
      Guid iidMgr = typeof(IAudioSessionManager2).GUID;
      object oMgr;
      if (defOut.Activate(ref iidMgr, 23, IntPtr.Zero, out oMgr) != 0 || oMgr == null) return false;
      IAudioSessionManager2 mgr = (IAudioSessionManager2)oMgr;
      IAudioSessionEnumerator sEnum;
      if (mgr.GetSessionEnumerator(out sEnum) != 0 || sEnum == null) return false;
      int count;
      if (sEnum.GetCount(out count) != 0) return false;
      Guid ctx = Guid.Empty;
      for (int i = 0; i < count; i++) {
        IAudioSessionControl ctrl;
        if (sEnum.GetSession(i, out ctrl) != 0 || ctrl == null) continue;
        IAudioSessionControl2 ctrl2 = ctrl as IAudioSessionControl2;
        if (ctrl2 == null) continue;
        uint upid = 0;
        ctrl2.GetProcessId(out upid);
        if ((int)upid != pid) continue;
        ISimpleAudioVolume sav = ctrl as ISimpleAudioVolume;
        if (sav == null) continue;
        if (sav.SetMasterVolume((float)pct / 100f, ref ctx) == 0) {
          if (pct > 0) sav.SetMute(false, ref ctx);
          ok = true;
        }
      }
    } catch { }
    return ok;
  }

  public static bool SetAppMute(int pid, bool mute) {
    if (pid <= 0) return false;
    bool ok = false;
    try {
      IMMDeviceEnumerator en = (IMMDeviceEnumerator)new MMDeviceEnumeratorComObject();
      IMMDevice defOut;
      if (en.GetDefaultAudioEndpoint(0, 1, out defOut) != 0 || defOut == null) return false;
      Guid iidMgr = typeof(IAudioSessionManager2).GUID;
      object oMgr;
      if (defOut.Activate(ref iidMgr, 23, IntPtr.Zero, out oMgr) != 0 || oMgr == null) return false;
      IAudioSessionManager2 mgr = (IAudioSessionManager2)oMgr;
      IAudioSessionEnumerator sEnum;
      if (mgr.GetSessionEnumerator(out sEnum) != 0 || sEnum == null) return false;
      int count;
      if (sEnum.GetCount(out count) != 0) return false;
      Guid ctx = Guid.Empty;
      for (int i = 0; i < count; i++) {
        IAudioSessionControl ctrl;
        if (sEnum.GetSession(i, out ctrl) != 0 || ctrl == null) continue;
        IAudioSessionControl2 ctrl2 = ctrl as IAudioSessionControl2;
        if (ctrl2 == null) continue;
        uint upid = 0;
        ctrl2.GetProcessId(out upid);
        if ((int)upid != pid) continue;
        ISimpleAudioVolume sav = ctrl as ISimpleAudioVolume;
        if (sav == null) continue;
        if (sav.SetMute(mute, ref ctx) == 0) ok = true;
      }
    } catch { }
    return ok;
  }

  public static bool SendMediaKey(ushort vk) {
    try {
      uint s = SendOneKey(vk, false);
      System.Threading.Thread.Sleep(25);
      s += SendOneKey(vk, true);
      return s > 0;
    } catch { return false; }
  }

  // Triggers Windows KSPROPERTY_ONESHOT_RECONNECT (0) or DISCONNECT (1) on Bluetooth audio topology + BluetoothSetServiceState
  public static bool ToggleBtConnection(string macHex12, bool connect) {
    if (string.IsNullOrEmpty(macHex12)) return false;
    string macUp = macHex12.Replace(":", "").Replace("-", "").ToUpperInvariant();
    bool anyOk = false;

    // 1) CoreAudio DeviceTopology KSPROPERTY_ONESHOT_RECONNECT / DISCONNECT (works for all A2DP/HFP earbuds & headsets)
    try {
      IMMDeviceEnumerator en = (IMMDeviceEnumerator)new MMDeviceEnumeratorComObject();
      IMMDeviceCollection col;
      // 1 (ACTIVE) | 4 (NOTPRESENT) | 8 (UNPLUGGED)
      if (en.EnumAudioEndpoints(0, 13, out col) == 0 && col != null) {
        uint n; col.GetCount(out n);
        Guid iidTopo = typeof(IDeviceTopology).GUID;
        Guid iidPart = typeof(IPart).GUID;
        Guid iidKs = typeof(IKsControl).GUID;
        Guid ksBt = new Guid("7fa06c40-b8f6-4c7e-8556-e8c33a12e54d");
        for (uint i = 0; i < n; i++) {
          IMMDevice d;
          if (col.Item(i, out d) != 0 || d == null) continue;
          object oTopo;
          if (d.Activate(ref iidTopo, 23, IntPtr.Zero, out oTopo) != 0 || oTopo == null) continue;
          IDeviceTopology topo = (IDeviceTopology)oTopo;
          IConnector conn;
          if (topo.GetConnector(0, out conn) != 0 || conn == null) continue;
          IConnector connTo;
          if (conn.GetConnectedTo(out connTo) != 0 || connTo == null) continue;
          IPart part = connTo as IPart;
          if (part == null) continue;
          IDeviceTopology peerTopo;
          if (part.GetTopologyObject(out peerTopo) != 0 || peerTopo == null) continue;
          string peerId;
          if (peerTopo.GetDeviceId(out peerId) != 0 || string.IsNullOrEmpty(peerId)) continue;
          if (peerId.ToUpperInvariant().IndexOf(macUp) < 0) continue;
          IMMDevice ksDev;
          if (en.GetDevice(peerId, out ksDev) != 0 || ksDev == null) continue;
          object oKs;
          if (ksDev.Activate(ref iidKs, 23, IntPtr.Zero, out oKs) != 0 || oKs == null) continue;
          IKsControl ks = (IKsControl)oKs;
          KSPROPERTY prop = new KSPROPERTY();
          prop.Set = ksBt;
          prop.Id = connect ? 0u : 1u;
          prop.Flags = 1u; // KSPROPERTY_TYPE_GET triggers oneshot in btha2dp/bthhfenum
          uint ret;
          int hr = ks.KsProperty(ref prop, (uint)Marshal.SizeOf(typeof(KSPROPERTY)), IntPtr.Zero, 0, out ret);
          if (hr == 0) anyOk = true;
        }
      }
    } catch { }

    // 2) Win32 BluetoothSetServiceState fallback for AudioSink / HandsFree / HID
    try {
      ulong addr = Convert.ToUInt64(macUp, 16);
      BLUETOOTH_FIND_RADIO_PARAMS rp = new BLUETOOTH_FIND_RADIO_PARAMS();
      rp.dwSize = (uint)Marshal.SizeOf(typeof(BLUETOOTH_FIND_RADIO_PARAMS));
      IntPtr hRadio;
      IntPtr hFind = IntPtr.Zero;
      if (BluetoothFindFirstRadio(ref rp, out hRadio) == 0 && hRadio != IntPtr.Zero) {
        try {
          BLUETOOTH_DEVICE_INFO bdi = new BLUETOOTH_DEVICE_INFO();
          bdi.dwSize = (uint)Marshal.SizeOf(typeof(BLUETOOTH_DEVICE_INFO));
          bdi.Address = addr;
          BluetoothGetDeviceInfo(hRadio, ref bdi);
          Guid[] svcs = new Guid[] {
            new Guid("0000110b-0000-1000-8000-00805f9b34fb"), // AudioSink
            new Guid("0000111e-0000-1000-8000-00805f9b34fb"), // Handsfree
            new Guid("00001124-0000-1000-8000-00805f9b34fb")  // HID
          };
          if (!connect) {
            foreach (Guid g in svcs) {
              Guid sg = g;
              if (BluetoothSetServiceState(hRadio, ref bdi, ref sg, 0u) == 0) anyOk = true;
            }
            if (anyOk) {
              System.Threading.Thread.Sleep(250);
              foreach (Guid g in svcs) {
                Guid sg = g;
                BluetoothSetServiceState(hRadio, ref bdi, ref sg, 1u);
              }
            }
          } else if (!anyOk) {
            foreach (Guid g in svcs) {
              Guid sg = g;
              if (BluetoothSetServiceState(hRadio, ref bdi, ref sg, 1u) == 0) anyOk = true;
            }
          }
        } finally {
          CloseHandle(hRadio);
        }
      }
    } catch { }

    return anyOk;
  }

  // Active Win32 Bluetooth radio inquiry (finds Classic devices in pairing mode that WinRT FindAllAsync misses)
  public static string[] ScanBtClassicUnpaired(byte timeoutMult) {
    var list = new List<string>();
    try {
      BLUETOOTH_DEVICE_SEARCH_PARAMS sp = new BLUETOOTH_DEVICE_SEARCH_PARAMS();
      sp.dwSize = (uint)Marshal.SizeOf(typeof(BLUETOOTH_DEVICE_SEARCH_PARAMS));
      sp.fReturnAuthenticated = false;
      sp.fReturnRemembered = false;
      sp.fReturnUnknown = true;
      sp.fReturnConnected = false;
      sp.fIssueInquiry = true;
      sp.cTimeoutMultiplier = timeoutMult > 0 ? timeoutMult : (byte)4;
      sp.hRadio = IntPtr.Zero;
      BLUETOOTH_DEVICE_INFO di = new BLUETOOTH_DEVICE_INFO();
      di.dwSize = (uint)Marshal.SizeOf(typeof(BLUETOOTH_DEVICE_INFO));
      IntPtr h = BluetoothFindFirstDevice(ref sp, ref di);
      if (h != IntPtr.Zero) {
        try {
          do {
            string mac = di.Address.ToString("x12");
            string name = (di.szName ?? "").Trim();
            if (!string.IsNullOrEmpty(name)) list.Add(mac + "|" + di.ulClassofDevice + "|" + name);
          } while (BluetoothFindNextDevice(h, ref di));
        } finally {
          BluetoothFindDeviceClose(h);
        }
      }
    } catch { }
    return list.ToArray();
  }

  static bool IsExtendedVk(ushort vk) {
    return vk == 0xA3 || vk == 0xA5 || vk == 0x5B || vk == 0x5C || (vk >= 0x21 && vk <= 0x28) || vk == 0x2D || vk == 0x2E;
  }

  static INPUT MakeKey(ushort vk, bool up) {
    INPUT inp = new INPUT();
    inp.type = 1; // INPUT_KEYBOARD
    inp.U.ki.wVk = vk;
    inp.U.ki.wScan = (ushort)MapVirtualKey(vk, 0);
    inp.U.ki.dwFlags = up ? 0x0002u : 0u;
    if (IsExtendedVk(vk)) inp.U.ki.dwFlags |= 0x0001u;
    return inp;
  }

  static uint SendOneKey(ushort vk, bool up) {
    INPUT[] arr = new INPUT[] { MakeKey(vk, up) };
    uint sent = SendInput(1, arr, Marshal.SizeOf(typeof(INPUT)));
    if (sent == 0) {
      byte scan = (byte)MapVirtualKey(vk, 0);
      uint flags = (up ? 0x0002u : 0u) | (IsExtendedVk(vk) ? 0x0001u : 0u);
      keybd_event((byte)vk, scan, flags, UIntPtr.Zero);
      sent = 1;
    }
    return sent;
  }

  public static bool SendGlobalCombo(ushort[] mods, ushort key) {
    try {
      uint sent = 0;
      for (int i = 0; i < mods.Length; i++) {
        sent += SendOneKey(mods[i], false);
        System.Threading.Thread.Sleep(22);
      }
      sent += SendOneKey(key, false);
      System.Threading.Thread.Sleep(75);
      sent += SendOneKey(key, true);
      System.Threading.Thread.Sleep(22);
      for (int i = mods.Length - 1; i >= 0; i--) {
        sent += SendOneKey(mods[i], true);
        System.Threading.Thread.Sleep(15);
      }
      return sent > 0;
    } catch { return false; }
  }
}
`;

const PS_WORKER = `
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ProgressPreference = 'SilentlyContinue'
$ErrorActionPreference = 'SilentlyContinue'

$dll = '__DLL__'
$csSrc = @'
__CS__
'@

$loaded = [bool]('SysGuideNative' -as [type])
if (-not $loaded -and $dll -and (Test-Path -LiteralPath $dll)) {
  try { Add-Type -Path $dll; $loaded = [bool]('SysGuideNative' -as [type]) } catch {}
}
if (-not $loaded) {
  if ($dll) {
    $own = $dll -replace '\\.dll$', ".$PID.dll"
    try {
      Add-Type -TypeDefinition $csSrc -OutputAssembly $own -OutputType Library
      Add-Type -Path $own
      $loaded = [bool]('SysGuideNative' -as [type])
      if ($loaded) { Copy-Item -LiteralPath $own -Destination $dll -Force -ErrorAction SilentlyContinue }
    } catch {}
  }
  if (-not $loaded) { Add-Type -TypeDefinition $csSrc }
}

Add-Type -AssemblyName System.Runtime.WindowsRuntime -ErrorAction SilentlyContinue
Add-Type -AssemblyName System.Windows.Forms -ErrorAction SilentlyContinue

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'
})[0]

function Await-WinRt($WinRtTask, $ResultType, $TimeoutMs = 5000) {
  if (-not $WinRtTask) { return $null }
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  if (-not $netTask.Wait($TimeoutMs)) { return $null }
  return $netTask.Result
}

[Windows.Devices.Radios.Radio,Windows.System.Devices,ContentType=WindowsRuntime] | Out-Null
[Windows.Devices.Radios.RadioState,Windows.System.Devices,ContentType=WindowsRuntime] | Out-Null
[Windows.Devices.Enumeration.DeviceInformation,Windows.Devices.Enumeration,ContentType=WindowsRuntime] | Out-Null
[Windows.Devices.Enumeration.DevicePairingKinds,Windows.Devices.Enumeration,ContentType=WindowsRuntime] | Out-Null
[Windows.Devices.Enumeration.DevicePairingResult,Windows.Devices.Enumeration,ContentType=WindowsRuntime] | Out-Null
[Windows.Devices.Bluetooth.BluetoothDevice,Windows.Devices.Bluetooth,ContentType=WindowsRuntime] | Out-Null
[Windows.Devices.Bluetooth.BluetoothLEDevice,Windows.Devices.Bluetooth,ContentType=WindowsRuntime] | Out-Null
[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.Streams.DataReader,Windows.Storage.Streams,ContentType=WindowsRuntime] | Out-Null

function Format-MediaAppName($aumid) {
  $s = ([string]$aumid).Trim()
  if (-not $s) { return 'Mídia' }
  $low = $s.ToLowerInvariant()
  if ($low -match 'spotify') { return 'Spotify' }
  if ($low -match 'youtubemusic|ytmusic|music\.youtube|th-ch\.youtube|pear-desktop|youtube-music') { return 'YouTube Music' }
  if ($low -match 'chrome') { return 'Chrome' }
  if ($low -match 'msedge|edge') { return 'Edge' }
  if ($low -match 'firefox') { return 'Firefox' }
  if ($low -match 'brave') { return 'Brave' }
  if ($low -match 'opera') { return 'Opera' }
  if ($low -match 'apple.*music|itunes') { return 'Apple Music' }
  if ($low -match 'vlc') { return 'VLC' }
  if ($low -match 'discord') { return 'Discord' }
  $leaf = $s.Split('!')[0].Split([char]92)[-1] -replace '\.exe$',''
  if ($leaf.Length -gt 24) { $leaf = $leaf.Substring(0, 24) }
  return $(if ($leaf) { $leaf } else { 'Mídia' })
}

function Get-SmtsSession {
  try {
    $mgr = Await-WinRt ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]) 1500
    if (-not $mgr) { return $null }
    $cur = $mgr.GetCurrentSession()
    if ($cur) {
      $pi = $cur.GetPlaybackInfo()
      if ($pi -and [string]$pi.PlaybackStatus -eq 'Playing') { return $cur }
    }
    $all = $mgr.GetSessions()
    if ($all) {
      foreach ($s in $all) {
        try {
          $pi = $s.GetPlaybackInfo()
          if ($pi -and [string]$pi.PlaybackStatus -eq 'Playing') { return $s }
        } catch {}
      }
      if ($cur) { return $cur }
      foreach ($s in $all) { return $s }
    }
    return $cur
  } catch { return $null }
}

function Get-MediaInfo($includeThumb = $false) {
  $empty = @{
    active = $false; status = 'Closed'; playing = $false
    title = ''; artist = ''; album = ''; appId = ''; appName = ''
    canPlayPause = $false; canNext = $false; canPrev = $false; thumbnail = ''
  }
  try {
    $sess = Get-SmtsSession
    if (-not $sess) { return $empty }
    $props = Await-WinRt ($sess.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]) 1200
    $pi = $sess.GetPlaybackInfo()
    $status = $(if ($pi) { [string]$pi.PlaybackStatus } else { 'Closed' })
    $title = $(if ($props -and $props.Title) { [string]$props.Title } else { '' })
    $artist = $(if ($props -and $props.Artist) { [string]$props.Artist } else { '' })
    $album = $(if ($props -and $props.AlbumTitle) { [string]$props.AlbumTitle } else { '' })
    $appId = [string]$sess.SourceAppUserModelId
    $ctrls = $(if ($pi) { $pi.Controls } else { $null })
    $thumb = ''
    if ($includeThumb -and $props -and $props.Thumbnail) {
      try {
        $stream = Await-WinRt ($props.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType]) 600
        if ($stream -and $stream.Size -gt 0 -and $stream.Size -le 131072) {
          $sz = [uint32]$stream.Size
          $reader = [Windows.Storage.Streams.DataReader]::new($stream.GetInputStreamAt(0))
          $null = Await-WinRt ($reader.LoadAsync($sz)) ([uint32]) 600
          $bytes = New-Object byte[] $sz
          $reader.ReadBytes($bytes)
          $ct = [string]$stream.ContentType
          if (-not $ct -or $ct -notmatch '^image/(png|jpeg|jpg|webp)$') { $ct = 'image/jpeg' }
          $thumb = "data:$ct;base64," + [Convert]::ToBase64String($bytes)
          $reader.Dispose()
        }
        if ($stream) { $stream.Dispose() }
      } catch {}
    }
    return @{
      active = ($title.Length -gt 0 -or $status -eq 'Playing' -or $status -eq 'Paused')
      status = $status
      playing = ($status -eq 'Playing')
      title = $title
      artist = $artist
      album = $album
      appId = $appId
      appName = (Format-MediaAppName $appId)
      canPlayPause = $(if ($ctrls) { [bool]$ctrls.IsPlayPauseToggleEnabled } else { $true })
      canNext = $(if ($ctrls) { [bool]$ctrls.IsNextEnabled } else { $true })
      canPrev = $(if ($ctrls) { [bool]$ctrls.IsPreviousEnabled } else { $true })
      thumbnail = $thumb
    }
  } catch { return $empty }
}

function Invoke-MediaControl($action) {
  $ok = $false
  try {
    $sess = Get-SmtsSession
    if ($sess) {
      if ($action -eq 'playPause') { $ok = [bool](Await-WinRt ($sess.TryTogglePlayPauseAsync()) ([bool]) 1200) }
      elseif ($action -eq 'next') { $ok = [bool](Await-WinRt ($sess.TrySkipNextAsync()) ([bool]) 1200) }
      elseif ($action -eq 'prev') { $ok = [bool](Await-WinRt ($sess.TrySkipPreviousAsync()) ([bool]) 1200) }
    }
  } catch {}
  if (-not $ok) {
    if ($action -eq 'playPause') { $ok = [SysGuideNative]::SendMediaKey([uint16]0xB3) }
    elseif ($action -eq 'next') { $ok = [SysGuideNative]::SendMediaKey([uint16]0xB0) }
    elseif ($action -eq 'prev') { $ok = [SysGuideNative]::SendMediaKey([uint16]0xB1) }
  }
  return $ok
}

function Get-AudioSessions {
  $raw = [SysGuideNative]::ListAudioSessions()
  $out = @()
  foreach ($s in $raw) {
    $out += @{
      pid = [int]$s[0]
      name = [string]$s[1]
      volume = [int]$s[2]
      muted = ($s[3] -eq '1')
      active = ($s[4] -eq '1')
    }
  }
  return @($out | Sort-Object @{Expression={ -not $_.active }}, @{Expression={ $_.name }})
}

function Get-AudioInfo {
  $muted = $false; $outId = ''; $outName = ''; $hasMic = $false; $micMuted = $false; $micName = ''
  $vol = [SysGuideNative]::GetMasterVolume([ref]$muted, [ref]$outId, [ref]$outName, [ref]$hasMic, [ref]$micMuted, [ref]$micName)
  $rawOuts = [SysGuideNative]::ListOutputs($outId)
  $outs = @()
  foreach ($o in $rawOuts) {
    $outs += @{ id = $o[0]; name = $o[1]; active = ($o[2] -eq '1') }
  }
  return @{
    volume = $vol
    muted = [bool]$muted
    outputId = $outId
    outputName = $outName
    outputs = $outs
    hasMic = [bool]$hasMic
    micMuted = [bool]$micMuted
    micName = $micName
  }
}

function Guess-BtCategory($name, $cats) {
  $n = ([string]$name).ToLowerInvariant()
  $c = ($cats -join ',').ToLowerInvariant()
  if ($n -match 'controller|dualsense|dualshock|xbox|joy-con|gamepad|8bitdo' -or $c -match 'gaming|gamepad') { return 'gamepad' }
  if ($n -match 'buds|airpods|headset|headphone|wh-|wf-|qcy|ugreen|harmony|edifier|jbl|sony|bose|soundcore|ear' -or $c -match 'audio|headset|headphones|speaker') { return 'audio' }
  if ($n -match 'mouse|mx master|deathadder|g pro|logitech' -or $c -match 'mouse') { return 'mouse' }
  if ($n -match 'key|k380|pebble|teclado' -or $c -match 'keyboard') { return 'keyboard' }
  return 'device'
}

function Extract-Mac($id, $propAddr) {
  if ($propAddr) {
    $p = ([string]$propAddr).Trim()
    if ($p -match '^[0-9a-fA-F:]{12,17}$') { return $p.Replace(':', '').ToUpperInvariant() }
  }
  if ($id -match '([0-9a-fA-F]{2}(?::[0-9a-fA-F]{2}){5})$') {
    return $matches[1].Replace(':', '').ToUpperInvariant()
  }
  return ''
}

function Get-RadiosInfo {
  $btAvail = $false; $btOn = $false; $btName = 'Bluetooth'
  $wifiAvail = $false; $wifiOn = $false; $wifiName = 'Wi-Fi'
  try {
    $radios = Await-WinRt ([Windows.Devices.Radios.Radio]::GetRadiosAsync()) ([System.Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]]) 3000
    if ($radios) {
      foreach ($r in $radios) {
        $k = [string]$r.Kind
        if ($k -eq 'Bluetooth') { $btAvail = $true; $btName = $r.Name; if ([string]$r.State -eq 'On') { $btOn = $true } }
        elseif ($k -eq 'WiFi') { $wifiAvail = $true; $wifiName = $r.Name; if ([string]$r.State -eq 'On') { $wifiOn = $true } }
      }
    }
  } catch {}
  return @{
    btAvail = $btAvail; btOn = $btOn; btName = $btName
    wifiAvail = $wifiAvail; wifiOn = $wifiOn; wifiName = $wifiName
  }
}

function Get-BtDevices($btOn) {
  $byKey = @{}
  try {
    $props = [System.Collections.Generic.List[string]]::new()
    $props.Add('System.Devices.Aep.IsConnected')
    $props.Add('System.Devices.Aep.Category')
    $props.Add('System.Devices.Aep.DeviceAddress')
    $d1 = Await-WinRt ([Windows.Devices.Enumeration.DeviceInformation]::FindAllAsync([Windows.Devices.Bluetooth.BluetoothDevice]::GetDeviceSelectorFromPairingState($true), $props)) ([Windows.Devices.Enumeration.DeviceInformationCollection]) 3500
    $d2 = Await-WinRt ([Windows.Devices.Enumeration.DeviceInformation]::FindAllAsync([Windows.Devices.Bluetooth.BluetoothLEDevice]::GetDeviceSelectorFromPairingState($true), $props)) ([Windows.Devices.Enumeration.DeviceInformationCollection]) 3500
    $all = @()
    if ($d1) { $all += @($d1) }
    if ($d2) { $all += @($d2) }
    foreach ($d in $all) {
      $nm = ([string]$d.Name).Trim()
      if (-not $nm) { continue }
      $mac = Extract-Mac $d.Id $d.Properties['System.Devices.Aep.DeviceAddress']
      $isLe = ([string]$d.Id).StartsWith('BluetoothLE#')
      $conn = $false
      if ($btOn -and $null -ne $d.Properties['System.Devices.Aep.IsConnected']) {
        $conn = [bool]$d.Properties['System.Devices.Aep.IsConnected']
      }
      if ($btOn -and -not $conn -and -not $isLe) {
        try {
          $bto = Await-WinRt ([Windows.Devices.Bluetooth.BluetoothDevice]::FromIdAsync($d.Id)) ([Windows.Devices.Bluetooth.BluetoothDevice]) 1200
          if ($bto -and [string]$bto.ConnectionStatus -eq 'Connected') { $conn = $true }
        } catch {}
      }
      $cat = Guess-BtCategory $nm $d.Properties['System.Devices.Aep.Category']
      $dedup = $(if ($isLe -or -not $mac) { 'nm:' + $nm.ToLowerInvariant() } else { 'mac:' + $mac })
      # Also merge BLE entry into existing Classic entry of the exact same device name
      foreach ($k in @($byKey.Keys)) {
        if ($byKey[$k].name.ToLowerInvariant() -eq $nm.ToLowerInvariant()) { $dedup = $k; break }
      }
      # Prefer Classic entry over BLE duplicate for dual-mode headsets/controllers, or keep connected=true if either is connected
      if ($byKey.ContainsKey($dedup)) {
        $ex = $byKey[$dedup]
        if ($conn) { $ex.connected = $true }
        if (-not $isLe -and $ex.isLe) {
          $ex.id = $d.Id; $ex.isLe = $false; $ex.kind = $cat
        }
      } else {
        $byKey[$dedup] = @{
          id = [string]$d.Id
          name = $nm
          mac = $mac
          connected = [bool]$conn
          paired = $true
          isLe = [bool]$isLe
          kind = $cat
        }
      }
    }
  } catch {}
  $arr = @($byKey.Values | Sort-Object @{Expression={ -not $_.connected }}, @{Expression={ $_.name }})
  return $arr
}

function Scan-BtUnpaired {
  $byKey = @{}
  try {
    # 1) Busca ativa via rádio Win32 (Classic): dispara inquiry de ~5 s e aquece o cache do Windows
    $classic = @()
    try { $classic = [SysGuideNative]::ScanBtClassicUnpaired([byte]4) } catch {}
    foreach ($line in $classic) {
      if (-not $line) { continue }
      $parts = ([string]$line).Split('|', 3)
      if ($parts.Length -lt 3) { continue }
      $mac = $parts[0].ToLowerInvariant()
      $nm = $parts[2].Trim()
      if (-not $nm -or $nm -match '^Unknown') { continue }
      $byKey[$mac] = @{
        id = ('btclassic:' + $mac)
        name = $nm
        mac = $mac
        connected = $false
        paired = $false
        kind = (Guess-BtCategory $nm $null)
      }
    }
    # 2) WinRT BLE: traz dispositivos Bluetooth LE (controles Xbox Series, fones BLE, etc.)
    $props = [System.Collections.Generic.List[string]]::new()
    $props.Add('System.Devices.Aep.Category')
    $props.Add('System.Devices.Aep.DeviceAddress')
    $props.Add('System.Devices.Aep.SignalStrength')
    $d2 = Await-WinRt ([Windows.Devices.Enumeration.DeviceInformation]::FindAllAsync([Windows.Devices.Bluetooth.BluetoothLEDevice]::GetDeviceSelectorFromPairingState($false), $props)) ([Windows.Devices.Enumeration.DeviceInformationCollection]) 3500
    $all = @()
    if ($d2) { $all += @($d2) }
    foreach ($d in $all) {
      $nm = ([string]$d.Name).Trim()
      if (-not $nm -or $nm -match '^Unknown') { continue }
      $mac = Extract-Mac $d.Id $d.Properties['System.Devices.Aep.DeviceAddress']
      $dedup = $(if ($mac) { $mac } else { $nm.ToLowerInvariant() })
      if (-not $byKey.ContainsKey($dedup) -or ([string]$byKey[$dedup].id).StartsWith('btclassic:')) {
        $byKey[$dedup] = @{
          id = [string]$d.Id
          name = $nm
          mac = $mac
          connected = $false
          paired = $false
          kind = (Guess-BtCategory $nm $d.Properties['System.Devices.Aep.Category'])
        }
      }
    }
  } catch {}
  return @($byKey.Values | Sort-Object name)
}

function Set-RadioKind($kindName, $enable) {
  $ok = $false
  try {
    $radios = Await-WinRt ([Windows.Devices.Radios.Radio]::GetRadiosAsync()) ([System.Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]]) 3000
    $targetState = $(if ($enable) { [Windows.Devices.Radios.RadioState]::On } else { [Windows.Devices.Radios.RadioState]::Off })
    foreach ($r in $radios) {
      if ($kindName -eq 'All' -or [string]$r.Kind -eq $kindName) {
        $res = Await-WinRt ($r.SetStateAsync($targetState)) ([Windows.Devices.Radios.RadioAccessStatus]) 4000
        if ([string]$res -eq 'Allowed') { $ok = $true }
      }
    }
  } catch {}
  return $ok
}

function Get-NetInfo($radios) {
  $connected = [System.Net.NetworkInformation.NetworkInterface]::GetIsNetworkAvailable()
  $netType = 'Desconectado'
  $netName = 'Sem rede'
  try {
    $nics = [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() | Where-Object {
      $_.OperationalStatus -eq 'Up' -and $_.NetworkInterfaceType -ne 'Loopback' -and $_.NetworkInterfaceType -ne 'Tunnel'
    }
    foreach ($n in $nics) {
      $ip = $n.GetIPProperties()
      if ($ip -and $ip.GatewayAddresses -and $ip.GatewayAddresses.Count -gt 0) {
        $connected = $true
        if ([string]$n.NetworkInterfaceType -match 'Wireless') {
          $netType = 'Wi-Fi'
          $ssid = ''
          try {
            $sh = & netsh wlan show interfaces 2>$null
            foreach ($ln in $sh) { if ($ln -match '^\\s*SSID\\s*:\\s*(.+)$') { $ssid = $matches[1].Trim(); break } }
          } catch {}
          $netName = $(if ($ssid) { $ssid } else { $n.Name })
        } else {
          $netType = 'Ethernet'
          $netName = $n.Name
        }
        break
      }
    }
  } catch {}
  $airplane = (-not $radios.btOn) -and (-not $radios.wifiOn) -and ($radios.btAvail -or $radios.wifiAvail)
  return @{
    connected = [bool]$connected
    type = $netType
    name = $netName
    wifiAvailable = [bool]$radios.wifiAvail
    wifiEnabled = [bool]$radios.wifiOn
    airplaneMode = [bool]$airplane
  }
}

function Get-PerfInfo {
  $cpu = [SysGuideNative]::GetCpuPercent()
  $mem = [SysGuideNative]::GetMemBytes()
  $ramUsedGb = [Math]::Round($mem[0] / 1073741824.0, 1)
  $ramTotalGb = [Math]::Round($mem[1] / 1073741824.0, 1)
  $ramPct = [int]$mem[2]

  $gpuPct = $null; $gpuTemp = $null; $gpuName = ''
  try {
    $nvsmi = 'C:\\Windows\\System32\\nvidia-smi.exe'
    if (-not (Test-Path -LiteralPath $nvsmi)) { $nvsmi = 'nvidia-smi.exe' }
    $nv = & $nvsmi --query-gpu=utilization.gpu,temperature.gpu,name --format=csv,noheader,nounits 2>$null
    if ($nv) {
      $p = ([string]($nv | Select-Object -First 1)).Split(',')
      if ($p.Length -ge 3) {
        $gpuPct = [int]($p[0].Trim())
        $gpuTemp = [int]($p[1].Trim())
        $gpuName = $p[2].Trim()
      }
    }
  } catch {}

  $batPct = $null; $charging = $false
  try {
    $ps = [System.Windows.Forms.SystemInformation]::PowerStatus
    if ($ps -and [string]$ps.BatteryChargeStatus -notmatch 'NoSystemBattery') {
      $batPct = [int][Math]::Round($ps.BatteryLifePercent * 100)
      $charging = ([string]$ps.PowerLineStatus -eq 'Online')
    }
  } catch {}

  $drives = @()
  try {
    foreach ($d in [System.IO.DriveInfo]::GetDrives()) {
      if ($d.IsReady -and $d.DriveType -eq 'Fixed') {
        $tot = [Math]::Round($d.TotalSize / 1073741824.0, 0)
        $free = [Math]::Round($d.AvailableFreeSpace / 1073741824.0, 0)
        $usedPct = $(if ($d.TotalSize -gt 0) { [int][Math]::Round((1.0 - ($d.AvailableFreeSpace / [double]$d.TotalSize)) * 100) } else { 0 })
        $drives += @{
          name = $d.Name.TrimEnd('\\')
          label = $d.VolumeLabel
          freeGb = $free
          totalGb = $tot
          usedPct = $usedPct
        }
      }
    }
  } catch {}

  return @{
    cpuPct = $cpu
    ramUsedGb = $ramUsedGb
    ramTotalGb = $ramTotalGb
    ramPct = $ramPct
    gpuPct = $gpuPct
    gpuTemp = $gpuTemp
    gpuName = $gpuName
    batteryPct = $batPct
    charging = $charging
    drives = $drives
  }
}

$VK_MAP = @{
  'ctrl' = [uint16]0xA2; 'control' = [uint16]0xA2; 'alt' = [uint16]0xA4; 'shift' = [uint16]0xA0; 'win' = [uint16]0x5B
  'esc' = [uint16]0x1B; 'enter' = [uint16]0x0D; 'space' = [uint16]0x20; 'tab' = [uint16]0x09; 'home' = [uint16]0x24
}
1..12 | ForEach-Object { $VK_MAP["f$_"] = [uint16](0x6F + $_) }
65..90 | ForEach-Object { $VK_MAP[[string][char]($_ + 32)] = [uint16]$_ }
48..57 | ForEach-Object { $VK_MAP[[string][char]$_] = [uint16]$_ }

function Send-ComboSpec($spec) {
  if (-not $spec) { $spec = 'ctrl+o' }
  $parts = ([string]$spec).ToLowerInvariant().Split('+') | ForEach-Object { $_.Trim() } | Where-Object { $_ }
  if ($parts.Count -eq 0) { return $false }
  $mods = @()
  for ($i = 0; $i -lt ($parts.Count - 1); $i++) {
    if ($VK_MAP.ContainsKey($parts[$i])) { $mods += [uint16]$VK_MAP[$parts[$i]] }
  }
  $last = $parts[$parts.Count - 1]
  if (-not $VK_MAP.ContainsKey($last)) { return $false }
  return [SysGuideNative]::SendGlobalCombo([uint16[]]$mods, [uint16]$VK_MAP[$last])
}

Write-Output '{"ready":true}'

while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $line = $line.Trim()
  if (-not $line) { continue }
  $id = 0
  try {
    $req = $line | ConvertFrom-Json
    $id = $req.id
    $cmd = [string]$req.cmd
    $res = $null

    switch ($cmd) {
      'state' {
        $radios = Get-RadiosInfo
        $audio = Get-AudioInfo
        $net = Get-NetInfo $radios
        $btDevs = $(if ($req.skipBtDevices) { @() } else { Get-BtDevices $radios.btOn })
        $perf = $(if ($req.includePerf) { Get-PerfInfo } else { $null })
        $media = Get-MediaInfo $false
        $res = @{
          audio = $audio
          media = $media
          bluetooth = @{
            available = [bool]$radios.btAvail
            enabled = [bool]$radios.btOn
            adapterName = $radios.btName
            devices = $btDevs
          }
          network = $net
          perf = $perf
        }
      }
      'media' {
        $res = @{
          media = (Get-MediaInfo ([bool]$req.includeThumb))
          sessions = (Get-AudioSessions)
        }
      }
      'mediaControl' {
        $act = [string]$req.action
        $ok = Invoke-MediaControl $act
        Start-Sleep -Milliseconds 140
        $res = @{ ok = $ok; media = (Get-MediaInfo $false) }
      }
      'audioSessions' {
        $res = @{ sessions = (Get-AudioSessions) }
      }
      'setAppVolume' {
        $ok = [SysGuideNative]::SetAppVolume([int]$req.pid, [int]$req.volume)
        $res = @{ ok = $ok; sessions = (Get-AudioSessions) }
      }
      'setAppMute' {
        $ok = [SysGuideNative]::SetAppMute([int]$req.pid, [bool]$req.muted)
        $res = @{ ok = $ok; sessions = (Get-AudioSessions) }
      }
      'audio' {
        $res = Get-AudioInfo
      }
      'setVolume' {
        $ok = [SysGuideNative]::SetMasterVolume([int]$req.volume)
        $res = @{ ok = $ok; audio = (Get-AudioInfo) }
      }
      'setMute' {
        $ok = [SysGuideNative]::SetMute([bool]$req.muted, [bool]$req.isMic)
        $res = @{ ok = $ok; audio = (Get-AudioInfo) }
      }
      'setAudioOutput' {
        $ok = [SysGuideNative]::SetDefaultOutput([string]$req.deviceId)
        Start-Sleep -Milliseconds 90
        $res = @{ ok = $ok; audio = (Get-AudioInfo) }
      }
      'setBluetooth' {
        $en = [bool]$req.enabled
        $ok = Set-RadioKind 'Bluetooth' $en
        Start-Sleep -Milliseconds $(if ($en) { 550 } else { 250 })
        $radios = Get-RadiosInfo
        $res = @{
          ok = $ok
          bluetooth = @{
            available = [bool]$radios.btAvail
            enabled = [bool]$radios.btOn
            adapterName = $radios.btName
            devices = (Get-BtDevices $radios.btOn)
          }
        }
      }
      'btConnect' {
        $radios = Get-RadiosInfo
        if (-not $radios.btOn) {
          Set-RadioKind 'Bluetooth' $true | Out-Null
          Start-Sleep -Milliseconds 650
        }
        $mac = [string]$req.mac
        $devId = [string]$req.deviceId
        $connect = [bool]$req.connect
        $ok = $false
        if ($mac) {
          $ok = [SysGuideNative]::ToggleBtConnection($mac, $connect)
        }
        if ($connect -and $devId -and -not $devId.StartsWith('BluetoothLE#')) {
          try {
            $bto = Await-WinRt ([Windows.Devices.Bluetooth.BluetoothDevice]::FromIdAsync($devId)) ([Windows.Devices.Bluetooth.BluetoothDevice]) 2500
            if ($bto) {
              $rf = Await-WinRt ($bto.GetRfcommServicesAsync([Windows.Devices.Bluetooth.BluetoothCacheMode]::Uncached)) ([Windows.Devices.Bluetooth.Rfcomm.RfcommDeviceServicesResult]) 2500
              if ([string]$bto.ConnectionStatus -eq 'Connected') { $ok = $true }
            }
          } catch {}
        }
        Start-Sleep -Milliseconds 650
        $radios2 = Get-RadiosInfo
        $res = @{
          ok = $ok
          bluetooth = @{
            available = [bool]$radios2.btAvail
            enabled = [bool]$radios2.btOn
            adapterName = $radios2.btName
            devices = (Get-BtDevices $radios2.btOn)
          }
        }
      }
      'btScan' {
        $radios = Get-RadiosInfo
        if (-not $radios.btOn) {
          Set-RadioKind 'Bluetooth' $true | Out-Null
          Start-Sleep -Milliseconds 650
        }
        $found = Scan-BtUnpaired
        $res = @{ ok = $true; found = $found }
      }
      'btPair' {
        $devId = [string]$req.deviceId
        $ok = $false; $status = 'Failed'
        if ($devId) {
          try {
            $di = $null
            if ($devId.StartsWith('btclassic:')) {
              $macHex = $devId.Substring(10) -replace '[^0-9a-fA-F]', ''
              if ($macHex.Length -eq 12) {
                $addr = [Convert]::ToUInt64($macHex, 16)
                $bto = Await-WinRt ([Windows.Devices.Bluetooth.BluetoothDevice]::FromBluetoothAddressAsync($addr)) ([Windows.Devices.Bluetooth.BluetoothDevice]) 5000
                if ($bto -and $bto.DeviceInformation) { $di = $bto.DeviceInformation }
              }
            } else {
              $di = Await-WinRt ([Windows.Devices.Enumeration.DeviceInformation]::CreateFromIdAsync($devId)) ([Windows.Devices.Enumeration.DeviceInformation]) 3000
            }
            if ($di -and $di.Pairing) {
              $pr = Await-WinRt ($di.Pairing.PairAsync()) ([Windows.Devices.Enumeration.DevicePairingResult]) 12000
              if ($pr) {
                $status = [string]$pr.Status
                if ($status -eq 'Paired' -or $status -eq 'AlreadyPaired') { $ok = $true }
              }
            }
          } catch { $status = $_.Exception.Message }
        }
        $radios = Get-RadiosInfo
        $res = @{
          ok = $ok
          status = $status
          bluetooth = @{
            available = [bool]$radios.btAvail
            enabled = [bool]$radios.btOn
            adapterName = $radios.btName
            devices = (Get-BtDevices $radios.btOn)
          }
        }
      }
      'setWifi' {
        $ok = Set-RadioKind 'WiFi' ([bool]$req.enabled)
        Start-Sleep -Milliseconds 350
        $radios = Get-RadiosInfo
        $res = @{ ok = $ok; network = (Get-NetInfo $radios) }
      }
      'setAirplane' {
        $air = [bool]$req.enabled
        $ok = Set-RadioKind 'All' (-not $air)
        Start-Sleep -Milliseconds 400
        $radios = Get-RadiosInfo
        $res = @{
          ok = $ok
          network = (Get-NetInfo $radios)
          bluetooth = @{
            available = [bool]$radios.btAvail
            enabled = [bool]$radios.btOn
            adapterName = $radios.btName
            devices = (Get-BtDevices $radios.btOn)
          }
        }
      }
      'perf' {
        $res = Get-PerfInfo
      }
      'hotkey' {
        $ok = Send-ComboSpec ([string]$req.spec)
        $res = @{ ok = $ok; spec = [string]$req.spec }
      }
      'touchKbd' {
        $method = 'ITipInvocation'
        $tabTip = 'C:\\Program Files\\Common Files\\microsoft shared\\ink\\TabTip.exe'
        if ((Test-Path -LiteralPath $tabTip) -and -not (Get-Process -Name 'TabTip' -ErrorAction SilentlyContinue)) {
          try { Start-Process -FilePath $tabTip -ErrorAction SilentlyContinue } catch {}
          Start-Sleep -Milliseconds 250
        }
        $ok = [SysGuideNative]::ToggleTouchKeyboard()
        if (-not $ok -and (Test-Path -LiteralPath $tabTip)) {
          try { Start-Process -FilePath $tabTip -ErrorAction SilentlyContinue } catch {}
          Start-Sleep -Milliseconds 220
          $ok = [SysGuideNative]::ToggleTouchKeyboard()
        }
        if (-not $ok) {
          $osk = 'C:\\Windows\\System32\\osk.exe'
          if (Test-Path -LiteralPath $osk) {
            try { Start-Process -FilePath $osk -ErrorAction SilentlyContinue; $ok = $true; $method = 'osk' } catch {}
          }
        }
        $res = @{ ok = $ok; method = $method }
      }
      default {
        $res = @{ ok = $false; error = "Unknown command: $cmd" }
      }
    }

    $payload = @{ id = $id; ok = $true; data = $res } | ConvertTo-Json -Depth 6 -Compress
    Write-Output $payload
  } catch {
    $errPayload = @{ id = $id; ok = $false; error = $_.Exception.Message } | ConvertTo-Json -Compress
    Write-Output $errPayload
  }
}
`;

function psQuoteSingle(s) {
  return String(s || '').replace(/['\u2018-\u201B]/g, c => c + c);
}

function createSystemGuideManager(opts = {}) {
  const dataDir = opts.dataDir || os.tmpdir();
  const log = opts.log || (() => {});
  const configFile = path.join(dataDir, 'guide-config.json');
  const setTimer = opts.setTimer || ((fn, ms) => { const t = setTimeout(fn, ms); if (t.unref) t.unref(); return t; });
  const clearTimer = opts.clearTimer || clearTimeout;
  const dllDir = path.join(dataDir, 'guide');
  const csHash = crypto.createHash('sha1').update(CS_SOURCE).digest('hex').slice(0, 12);
  const dllPath = path.join(dllDir, `sysguide-${csHash}.dll`);

  let config = loadConfig();
  let proc = null;
  let ps1Path = null;
  let seq = 0;
  let pending = new Map();
  let stdoutBuf = '';
  let lastStateCache = null;
  let lastStateAt = 0;

  function loadConfig() {
    // arquivo cortado (energia, app morto no meio da troca de versão) não pode virar Alt+G calado: vale a cópia
    for (const f of [configFile, configFile + '.bak']) {
      try {
        if (fs.existsSync(f)) return normalizeConfig(JSON.parse(fs.readFileSync(f, 'utf8')));
      } catch (e) { log('[fork:guide]', path.basename(f), 'ilegível:', e.message); }
    }
    return normalizeConfig(DEFAULT_CONFIG); // (normalizado: traz o holdR3ToOpen derivado)
  }

  function normalizeConfig(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const validPos = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
    const pos = typeof src.fpsOverlayPosition === 'string' && validPos.includes(src.fpsOverlayPosition)
      ? src.fpsOverlayPosition : 'top-left';
    return {
      fpsHotkey: typeof src.fpsHotkey === 'string' && src.fpsHotkey.trim() ? src.fpsHotkey.trim().toLowerCase() : 'ctrl+o',
      fpsOverlayPosition: pos,
      guideHotkey: normalizeGuideHotkey(src.guideHotkey),
      autoPauseOnGuide: src.autoPauseOnGuide !== false,
      gamepadCursor: !!src.gamepadCursor,
      guidePadHold: normalizeGuidePadHold(src.guidePadHold),
      holdR3ToOpen: normalizeGuidePadHold(src.guidePadHold) !== 'off', // (só leitura: o interruptor das Configurações)
      compactMode: src.compactMode !== false
    };
  }

  let globalShortcutRef = null;
  let registeredAccel = '';
  let guideTriggerFn = null;

  // Tecla ocupada (a versão antiga ainda fechando depois de atualizar, por exemplo) é tentada de novo até soltar
  let retryT = null, retryN = 0;
  const complained = new Set();
  function complain(msg, k) { if (!complained.has(k)) { complained.add(k); log(msg, k); } }
  function retryHotkeys() {
    if (retryT || !globalShortcutRef) return;
    retryT = setTimer(() => {
      retryT = null;
      if (!globalShortcutRef) return;
      registerMain();
      if (allyWanted) registerAlly();
    }, retryN++ < 10 ? 3000 : 30000);
  }
  function registerMain() {
    const accel = toElectronAccelerator(config.guideHotkey);
    if (!accel || registeredAccel === accel) return true;
    let ok = false;
    try { ok = !!globalShortcutRef.register(accel, () => { if (guideTriggerFn) guideTriggerFn(); }); } catch (e) { log('guide hotkey register error:', e.message); }
    if (ok) { registeredAccel = accel; complained.delete(accel); } else { complain('guide hotkey already taken by another program:', accel); retryHotkeys(); }
    return ok;
  }

  function disposeHotkey() {
    clearTimer(retryT);
    retryT = null;
    if (globalShortcutRef && registeredAccel) {
      try { globalShortcutRef.unregister(registeredAccel); } catch (e) { log('guide hotkey unregister error:', e.message); }
    }
    registeredAccel = '';
  }

  function applyHotkey(globalShortcut, onTrigger) {
    if (globalShortcut) globalShortcutRef = globalShortcut;
    if (typeof onTrigger === 'function') guideTriggerFn = onTrigger;
    disposeHotkey();
    retryN = 0;
    // M1/M2 valem ao abrir, sem esperar o controle: ele pode já estar gravado pela versão anterior
    if (globalShortcutRef && usaBotoesDoAlly(config.guideHotkey)) setAllyKeys(true);
    else if (globalShortcutRef && allyWanted) registerAlly();
    const accel = toElectronAccelerator(config.guideHotkey);
    if (!globalShortcutRef || !accel) {
      return { ok: true, registered: false, hotkey: config.guideHotkey, accel: '' };
    }
    try {
      const ok = registerMain();
      return { ok, registered: ok, hotkey: config.guideHotkey, accel };
    } catch (e) {
      log('guide hotkey register error:', e.message);
      return { ok: false, registered: false, hotkey: config.guideHotkey, accel };
    }
  }

  // M1/M2 gravados no chip do Ally. Segurar repete a tecla: só o primeiro aperto da rajada conta, senão o Guia abre e fecha
  const ALLY_KEYS = ['F17', 'F18'];
  let allyKeys = [], allyWanted = false;
  let allyLast = 0, allyBurst = false;
  function setAllyKeys(on) {
    if (!globalShortcutRef) return [];
    allyWanted = !!on;
    if (on) return registerAlly();
    for (const k of allyKeys) { try { globalShortcutRef.unregister(k); } catch (e) { log('ally key unregister error:', k, e.message); } }
    allyKeys = [];
    return allyKeys;
  }
  function registerAlly() {
    for (const k of ALLY_KEYS.filter(x => !allyKeys.includes(x))) {
      let ok = false;
      try {
        ok = globalShortcutRef.register(k, () => {
          // a 1ª repetição do Windows pode levar 1 s; as seguintes vêm coladas
          const now = Date.now(), again = now - allyLast < (allyBurst ? 600 : 1100);
          allyLast = now;
          allyBurst = again;
          if (!again && guideTriggerFn) guideTriggerFn();
        });
      } catch (e) { log('ally key register error:', k, e.message); }
      if (ok) { allyKeys.push(k); complained.delete(k); } else { complain('ally key already taken by another program:', k); retryHotkeys(); }
    }
    return allyKeys;
  }

  function saveConfig(patch) {
    // "Abrir o Guia segurando R3" (Configurações do Console e do Desktop, onboarding) grava holdR3ToOpen; quem vale
    // para o ajudante do controle é guidePadHold. Desligar vira 'off'; ligar volta ao R3 só se estava desligado
    patch = applyHoldR3(config, patch);
    config = normalizeConfig({ ...config, ...(patch || {}) });
    try {
      fs.mkdirSync(path.dirname(configFile), { recursive: true });
      // a cópia primeiro, inteira, e só depois o arquivo: um corte no meio nunca estraga os dois (menos de 1 KB cada)
      const txt = JSON.stringify(config, null, 2);
      fs.writeFileSync(configFile + '.bak', txt, 'utf8');
      fs.writeFileSync(configFile, txt, 'utf8');
    } catch (e) {
      log('guide config save error:', e.message);
    }
    if (patch && Object.prototype.hasOwnProperty.call(patch, 'guideHotkey') && globalShortcutRef) {
      applyHotkey(globalShortcutRef, guideTriggerFn);
    }
    return { ...config };
  }

  function ensureWorker() {
    if (process.platform !== 'win32') return false;
    if (proc && !proc.killed) return true;
    try {
      fs.mkdirSync(dllDir, { recursive: true });
      for (const f of fs.readdirSync(dllDir)) {
        if (f !== `sysguide-${csHash}.dll` && f.endsWith('.dll')) {
          try { fs.unlinkSync(path.join(dllDir, f)); } catch {}
        }
      }
    } catch {}

    const script = PS_WORKER
      .replace('__DLL__', () => psQuoteSingle(dllPath))
      .replace('__CS__', () => CS_SOURCE);

    ps1Path = path.join(os.tmpdir(), `meuhub-sysguide-${process.pid}-${Date.now()}.ps1`);
    try {
      fs.writeFileSync(ps1Path, '\ufeff' + script, 'utf8');
    } catch (e) {
      log('sysguide script write failed:', e.message);
      return false;
    }

    try {
      proc = spawn('powershell.exe', [
        '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', ps1Path
      ], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (e) {
      log('sysguide spawn failed:', e.message);
      proc = null;
      return false;
    }

    const me = proc;
    stdoutBuf = '';
    me.stdout.on('data', chunk => {
      stdoutBuf += chunk.toString('utf8');
      let nl;
      while ((nl = stdoutBuf.indexOf('\n')) >= 0) {
        const line = stdoutBuf.slice(0, nl).trim();
        stdoutBuf = stdoutBuf.slice(nl + 1);
        if (!line || line[0] !== '{') continue;
        try {
          const msg = JSON.parse(line);
          if (msg.ready) {
            log('sysguide worker ready');
            continue;
          }
          if (msg.id && pending.has(msg.id)) {
            const p = pending.get(msg.id);
            pending.delete(msg.id);
            clearTimeout(p.timer);
            if (msg.ok) p.resolve(msg.data);
            else p.reject(new Error(msg.error || 'Falha no comando de sistema'));
          }
        } catch {}
      }
    });

    me.stderr.on('data', d => {
      const s = String(d || '').trim();
      if (s) log('sysguide stderr:', s.slice(0, 240));
    });

    me.on('exit', () => {
      if (proc === me) proc = null;
      try { if (ps1Path) fs.unlinkSync(ps1Path); } catch {}
      for (const [, p] of pending) {
        clearTimeout(p.timer);
        p.reject(new Error('Worker reiniciando'));
      }
      pending.clear();
    });

    return true;
  }

  function callWorker(cmd, payload = {}, timeoutMs = 8000) {
    if (process.platform !== 'win32') {
      return Promise.resolve(mockFallback(cmd, payload));
    }
    if (!ensureWorker() || !proc || !proc.stdin) {
      return Promise.resolve(mockFallback(cmd, payload));
    }
    return new Promise((resolve, reject) => {
      const id = ++seq;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`Tempo esgotado em ${cmd}`));
      }, timeoutMs);
      pending.set(id, { resolve, reject, timer });
      try {
        proc.stdin.write(JSON.stringify({ id, cmd, ...payload }) + '\n', 'utf8');
      } catch (e) {
        clearTimeout(timer);
        pending.delete(id);
        reject(e);
      }
    });
  }

  function mockFallback(cmd) {
    const empty = {
      audio: { volume: 50, muted: false, outputId: '', outputName: 'Padrão', outputs: [], hasMic: false, micMuted: false, micName: '' },
      media: normalizeMediaState(null),
      sessions: [],
      bluetooth: { available: false, enabled: false, adapterName: 'Bluetooth', devices: [] },
      network: { connected: true, type: 'Ethernet', name: 'Rede', wifiAvailable: false, wifiEnabled: false, airplaneMode: false },
      perf: { cpuPct: 0, ramUsedGb: 0, ramTotalGb: 0, ramPct: 0, gpuPct: null, gpuTemp: null, gpuName: '', batteryPct: null, charging: false, drives: [] }
    };
    if (cmd === 'perf') return empty.perf;
    if (cmd === 'audio') return empty.audio;
    if (cmd === 'media') return { media: empty.media, sessions: [] };
    if (cmd === 'mediaControl') return { ok: false, media: empty.media };
    if (cmd === 'audioSessions' || cmd === 'setAppVolume' || cmd === 'setAppMute') return { ok: false, sessions: [] };
    return empty;
  }

  function toArr(v) {
    if (Array.isArray(v)) return v;
    return v && typeof v === 'object' ? [v] : [];
  }

  function normalizeStateShape(raw) {
    const d = raw && typeof raw === 'object' ? raw : {};
    if (d.audio && typeof d.audio === 'object') {
      d.audio.volume = Math.max(0, Math.min(100, Math.round(Number(d.audio.volume) || 0)));
      d.audio.muted = !!d.audio.muted;
      d.audio.outputs = toArr(d.audio.outputs);
    }
    if ('media' in d) {
      d.media = normalizeMediaState(d.media);
    }
    if (d.bluetooth && typeof d.bluetooth === 'object') {
      d.bluetooth.available = !!d.bluetooth.available;
      d.bluetooth.enabled = !!d.bluetooth.enabled;
      d.bluetooth.devices = toArr(d.bluetooth.devices);
    } else if ('bluetooth' in d) {
      d.bluetooth = { available: false, enabled: false, adapterName: 'Bluetooth', devices: [] };
    }
    if (d.network && typeof d.network === 'object') {
      d.network.connected = !!d.network.connected;
    }
    if (d.perf && typeof d.perf === 'object') {
      d.perf.cpuPct = Math.max(0, Math.min(100, Math.round(Number(d.perf.cpuPct) || 0)));
      d.perf.drives = toArr(d.perf.drives);
    }
    return d;
  }

  async function getState(options = {}) {
    const now = Date.now();
    if (!options.force && !options.includePerf && lastStateCache && now - lastStateAt < 1200) {
      return { ...lastStateCache, fpsEnabled, config: { ...config } };
    }
    const raw = await callWorker('state', {
      includePerf: !!options.includePerf,
      skipBtDevices: !!options.skipBtDevices
    }, 9000);
    const data = normalizeStateShape(raw);
    if (!options.skipBtDevices) {
      lastStateCache = data;
      lastStateAt = Date.now();
    }
    return { ...data, fpsEnabled, config: { ...config } };
  }

  async function setVolume(volume) {
    const v = Math.max(0, Math.min(100, Math.round(Number(volume) || 0)));
    const r = await callWorker('setVolume', { volume: v }, 3500);
    if (lastStateCache && r && r.audio) lastStateCache.audio = r.audio;
    return r;
  }

  async function setMute(muted, isMic = false) {
    const r = await callWorker('setMute', { muted: !!muted, isMic: !!isMic }, 3500);
    if (lastStateCache && r && r.audio) lastStateCache.audio = r.audio;
    return r;
  }

  async function setAudioOutput(deviceId) {
    const r = await callWorker('setAudioOutput', { deviceId: String(deviceId || '') }, 4500);
    if (lastStateCache && r && r.audio) lastStateCache.audio = r.audio;
    return r;
  }

  async function setBluetoothEnabled(enabled) {
    const r = await callWorker('setBluetooth', { enabled: !!enabled }, 8000);
    if (lastStateCache && r && r.bluetooth) lastStateCache.bluetooth = r.bluetooth;
    return r;
  }

  async function connectBluetoothDevice({ deviceId, mac, connect }) {
    const r = await callWorker('btConnect', {
      deviceId: String(deviceId || ''),
      mac: String(mac || ''),
      connect: connect !== false
    }, 10000);
    if (lastStateCache && r && r.bluetooth) lastStateCache.bluetooth = r.bluetooth;
    return r;
  }

  async function scanBluetoothDevices() {
    const r = await callWorker('btScan', {}, 25000);
    const raw = r && r.found;
    const found = Array.isArray(raw) ? raw : (raw && typeof raw === 'object' ? [raw] : []);
    return { ...(r || { ok: false }), found };
  }

  async function pairBluetoothDevice(deviceId) {
    const r = await callWorker('btPair', { deviceId: String(deviceId || '') }, 16000);
    if (lastStateCache && r && r.bluetooth) lastStateCache.bluetooth = r.bluetooth;
    return r;
  }

  async function setWifiEnabled(enabled) {
    const r = await callWorker('setWifi', { enabled: !!enabled }, 6000);
    if (lastStateCache && r && r.network) lastStateCache.network = r.network;
    return r;
  }

  async function setAirplaneMode(enabled) {
    const r = await callWorker('setAirplane', { enabled: !!enabled }, 7000);
    if (lastStateCache && r) {
      if (r.network) lastStateCache.network = r.network;
      if (r.bluetooth) lastStateCache.bluetooth = r.bluetooth;
    }
    return r;
  }

  async function getPerf() {
    return callWorker('perf', {}, 5000);
  }

  async function getMedia(options = {}) {
    const r = await callWorker('media', { includeThumb: !!options.includeThumb }, 4500);
    const media = normalizeMediaState(r && r.media);
    const sessions = normalizeAudioSessions(r && r.sessions);
    if (lastStateCache) lastStateCache.media = media;
    return { media, sessions };
  }

  async function mediaControl(action) {
    const act = String(action || '').trim();
    if (!MEDIA_ACTIONS.has(act)) throw new Error('Ação de mídia inválida.');
    const r = await callWorker('mediaControl', { action: act }, 4000);
    const media = normalizeMediaState(r && r.media);
    if (lastStateCache) lastStateCache.media = media;
    return { ok: !!(r && r.ok), media };
  }

  async function getAudioSessions() {
    const r = await callWorker('audioSessions', {}, 4000);
    return { sessions: normalizeAudioSessions(r && r.sessions) };
  }

  async function setAppVolume(pid, volume) {
    const p = Math.round(Number(pid) || 0);
    if (!Number.isInteger(p) || p <= 0) throw new Error('PID de aplicativo inválido.');
    const v = Math.max(0, Math.min(100, Math.round(Number(volume) || 0)));
    const r = await callWorker('setAppVolume', { pid: p, volume: v }, 3500);
    return { ok: !!(r && r.ok), sessions: normalizeAudioSessions(r && r.sessions) };
  }

  async function setAppMute(pid, muted) {
    const p = Math.round(Number(pid) || 0);
    if (!Number.isInteger(p) || p <= 0) throw new Error('PID de aplicativo inválido.');
    const r = await callWorker('setAppMute', { pid: p, muted: !!muted }, 3500);
    return { ok: !!(r && r.ok), sessions: normalizeAudioSessions(r && r.sessions) };
  }

  let fpsEnabled = false;

  async function triggerFpsHotkey(customSpec) {
    const spec = (typeof customSpec === 'string' && customSpec.trim()) ? customSpec.trim() : config.fpsHotkey || 'ctrl+o';
    const res = await callWorker('hotkey', { spec }, 3500);
    if (res && res.ok) fpsEnabled = !fpsEnabled;
    return { ...(res || { ok: false, spec }), enabled: fpsEnabled };
  }

  async function showTouchKeyboard() {
    if (process.platform !== 'win32') return { ok: false };
    try {
      const r = await callWorker('touchKbd', {}, 5000);
      if (r && r.ok) return { ok: true, method: r.method || 'ITipInvocation' };
    } catch (e) {
      log('touchKbd worker failed:', e.message);
    }
    const osk = 'C:\\Windows\\System32\\osk.exe';
    if (fs.existsSync(osk)) {
      try {
        const p = spawn('explorer.exe', [osk], { detached: true, stdio: 'ignore', windowsHide: false });
        p.on('error', e => log('osk spawn failed:', e.message));
        p.unref();
        return { ok: true, method: 'osk', exe: osk };
      } catch (e) {
        log('osk launch failed:', e.message);
      }
    }
    return { ok: false };
  }

  let prewarmT = null;

  function prewarm() {
    if (process.platform !== 'win32') return;
    clearTimeout(prewarmT);
    prewarmT = setTimeout(() => { prewarmT = null; ensureWorker(); }, 2200);
    if (prewarmT.unref) prewarmT.unref();
  }

  function stop() {
    clearTimeout(prewarmT);
    prewarmT = null;
    setAllyKeys(false);
    disposeHotkey();
    globalShortcutRef = null;
    if (proc) {
      const p = proc;
      proc = null;
      try { if (p.stdin) p.stdin.destroy(); } catch {}
      try { if (p.stdout) p.stdout.destroy(); } catch {}
      try { if (p.stderr) p.stderr.destroy(); } catch {}
      try { p.kill(); } catch {}
    }
    try { if (ps1Path) fs.unlinkSync(ps1Path); } catch {}
  }

  return {
    getConfig: () => ({ ...config }),
    setConfig: saveConfig,
    normalizeConfig,
    applyHotkey,
    setAllyKeys,
    disposeHotkey,
    GUIDE_HOTKEY_PRESETS,
  GUIDE_PAD_PRESETS,
  GUIDE_PAD_MASKS,
  normalizeGuidePadHold,
  guidePadMask,
    getState,
    setVolume,
    setMute,
    setAudioOutput,
    setBluetoothEnabled,
    connectBluetoothDevice,
    scanBluetoothDevices,
    pairBluetoothDevice,
    setWifiEnabled,
    setAirplaneMode,
    getPerf,
    getMedia,
    mediaControl,
    getAudioSessions,
    setAppVolume,
    setAppMute,
    triggerFpsHotkey,
    showTouchKeyboard,
    prewarm,
    stop
  };
}

const MEDIA_ACTIONS = new Set(['playPause', 'next', 'prev']);

function normalizeMediaState(raw) {
  const m = raw && typeof raw === 'object' ? raw : {};
  const status = String(m.status || 'Closed').slice(0, 32);
  const title = String(m.title || '').trim().slice(0, 180);
  const artist = String(m.artist || '').trim().slice(0, 140);
  const album = String(m.album || '').trim().slice(0, 140);
  const appId = String(m.appId || '').trim().slice(0, 180);
  const appName = String(m.appName || '').trim().slice(0, 60);
  const thumbRaw = String(m.thumbnail || '');
  const thumbnail = /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(thumbRaw) && thumbRaw.length <= 200000 ? thumbRaw : '';
  const playing = status === 'Playing' || !!m.playing;
  const active = !!(m.active || title || playing || status === 'Paused');
  return {
    active,
    status,
    playing,
    title,
    artist,
    album,
    appId,
    appName: appName || (active ? 'Mídia' : ''),
    canPlayPause: m.canPlayPause !== false,
    canNext: m.canNext !== false,
    canPrev: m.canPrev !== false,
    thumbnail
  };
}

function normalizeAudioSessions(raw) {
  const arr = Array.isArray(raw) ? raw : (raw && typeof raw === 'object' ? [raw] : []);
  const out = [];
  const seen = new Set();
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const pid = Math.round(Number(item.pid) || 0);
    if (pid <= 0 || seen.has(pid)) continue;
    seen.add(pid);
    out.push({
      pid,
      name: String(item.name || `App #${pid}`).trim().slice(0, 80),
      volume: Math.max(0, Math.min(100, Math.round(Number(item.volume) || 0))),
      muted: !!item.muted,
      active: !!item.active
    });
  }
  return out;
}

module.exports = {
  createSystemGuideManager,
  DEFAULT_CONFIG,
  GUIDE_HOTKEY_PRESETS,
  GUIDE_PAD_PRESETS,
  GUIDE_PAD_MASKS,
  normalizeGuidePadHold,
  guidePadMask,
  MEDIA_ACTIONS,
  normalizeGuideHotkey,
  usaBotoesDoAlly,
  normalizeMediaState,
  normalizeAudioSessions
};
