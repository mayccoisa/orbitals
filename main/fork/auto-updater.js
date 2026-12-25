'use strict';
// [FORK] Meu Hub Release Checker & Transparent Self-Updater (main/fork/auto-updater.js)
// Checks GitHub Releases (mayccoisa/orbitals, supporting both Private and Public repo modes),
// extracts structured PT-BR release notes ("O que há de novo"), downloads & verifies SHA-256,
// creates a mandatory safety backup of user data/files, and runs a detached atomic PowerShell
// helper that swaps files after exit (with full rollback on failure) and relaunches Meu Hub.

// [FORK] APP-INSTALADO-PLAN: o fs do Electron trata todo .asar como pasta, e o pacote em pasta traz resources\app.asar,
// que aqui é só um arquivo a extrair e apagar (fs.rm na pasta de estágio dava EBUSY). O original-fs é o fs sem essa
// camada; o atualizador nunca lê de dentro de um asar.
const fs = process.versions.electron ? require('original-fs') : require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const zlib = require('zlib');
const https = require('https');
const http = require('http');
const i18n = require('./i18n');
const { t } = i18n; // [FORK] idioma: erros mostrados na janela de atualização
const { execFile, spawn } = require('child_process');
const { Transform, Readable } = require('stream');
const { pipeline } = require('stream/promises');
const fsx = require('./util/fsx');

const DEFAULT_REPO = 'mayccoisa/orbitals';
const MAX_DOWNLOAD_BYTES = 750 * 1024 * 1024;
const MAX_UNPACKED_BYTES = 1600 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 6000;
const SAFE_VER_RE = /^[0-9A-Za-z][0-9A-Za-z.+-]{0,63}$/;
const REPO_RE = /^[A-Za-z0-9_.-]{1,64}\/[A-Za-z0-9_.-]{1,100}$/;

// Public channel: the releases repo is private, so a machine without a GitHub token (a ROG Ally, anyone who
// downloaded from the site) reads the site's latest.json, published with the same zip and SHA-256 as the release.
const DEFAULT_SITE_MANIFEST = 'https://orbitals.maykcoisa.com.br/download/latest.json';
// [FORK] Nightling channel manifest lives next to latest.json; the name is derived from the stable manifest so a
// self-hosted site keeps working unchanged. It is only ever requested when the nightling flag is on.
function nightlingManifestFor(siteUrl) {
  if (!siteUrl) return '';
  try {
    const u = new URL(siteUrl);
    const segments = u.pathname.split('/');
    const last = segments[segments.length - 1];
    if (!/^latest\.json$/i.test(last)) return '';
    segments[segments.length - 1] = 'latest-nightling.json';
    u.pathname = segments.join('/');
    return u.toString();
  } catch {
    return '';
  }
}

const ALLOWED_GITHUB_HOSTS = [
  /^orbitals\.maykcoisa\.com\.br$/i,
  /^api\.github\.com$/i,
  /^github\.com$/i,
  /^([a-z0-9-]+\.)*githubusercontent\.com$/i
];

// Protected top-level directories never overwritten during an update
const PROTECTED_TOP_DIRS = new Set(['data', 'node_modules', '.git', 'dist']);
// [FORK] APP-INSTALADO-PLAN: as únicas pastas que o pacote em pasta (dist\win-unpacked) pode trazer
const PASTA_DIRS = new Set(['resources', 'locales']);

// User state files backed up before every update
const USER_STATE_FILES = [
  'config.json',
  'history.json',
  'local-library.json',
  'captures-config.json',
  'guide-config.json',
  'store-config.json',
  'activity-sessions.json',
  'platform-meta.json',
  'save-vault.json',
  'updater-config.json',
  'game-notes.json'
];

function parseSemver(v) {
  const m = /^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?/.exec(String(v || '').trim());
  if (!m) return null;
  return {
    nums: [Number(m[1]), Number(m[2] || 0), Number(m[3] || 0)],
    pre: m[4] ? m[4].split('.').map(x => (/^\d+$/.test(x) ? Number(x) : x)) : []
  };
}

function compareSemver(a, b) {
  const x = parseSemver(a);
  const y = parseSemver(b);
  if (!x || !y) return 0;
  for (let i = 0; i < 3; i++) {
    if (x.nums[i] !== y.nums[i]) return x.nums[i] - y.nums[i];
  }
  if (!x.pre.length || !y.pre.length) {
    return (x.pre.length ? -1 : 0) + (y.pre.length ? 1 : 0);
  }
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i];
    const q = y.pre[i];
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    if (p === q) continue;
    if (typeof p === 'number' && typeof q === 'number') return p - q;
    if (typeof p === 'number') return -1;
    if (typeof q === 'number') return 1;
    return p < q ? -1 : 1;
  }
  return 0;
}

// [FORK] Nightling: a release counts as pre-release either by the GitHub flag or by a pre-release tag suffix
// (v1.38.0-nightling.1). Machines with nightling off never take either.
function isPrereleaseRelease(r) {
  if (r && r.prerelease) return true;
  const v = parseSemver(r && r.tag_name);
  return !!(v && v.pre && v.pre.length);
}

function parseReleaseNotes(markdown) {
  const raw = String(markdown || '').replace(/\r\n/g, '\n').trim();
  const sections = [];
  const highlights = [];
  let current = { heading: 'Novidades desta versão', items: [] };

  for (const line of raw.split('\n')) {
    const t = line.trim();
    if (!t) continue;
    const hMatch = /^#{1,4}\s+(.+)$/.exec(t);
    if (hMatch) {
      const headingText = hMatch[1].replace(/^\[[^\]]+\]\s*[-–—]?\s*/, '').trim();
      if (current.items.length) sections.push(current);
      current = { heading: headingText || 'Detalhes', items: [] };
      continue;
    }
    const bMatch = /^[-*•]\s+(.+)$/.exec(t);
    if (bMatch) {
      const clean = bMatch[1]
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .trim();
      if (clean) {
        current.items.push(clean);
        if (highlights.length < 6) highlights.push(clean);
      }
    } else if (t.length > 2 && !/^---+$/.test(t)) {
      current.items.push(t);
    }
  }
  if (current.items.length) sections.push(current);
  return { raw: raw.slice(0, 12000), highlights, sections };
}

// [FORK] Novidades bilíngues (M8). O release leva as notas em pt e, depois da linha EN_MARKER, as em inglês
// (scripts/fork-release.js monta a partir do CHANGELOG.en.md). Cada idioma pega a sua parte; sem parte en, vale o pt.
const EN_MARKER = '<!-- en -->';
function notesForLang(body, lang) {
  const raw = String(body || '');
  const i = raw.indexOf(EN_MARKER);
  if (i < 0) return raw;
  const en = raw.slice(i + EN_MARKER.length).trim();
  return lang === 'en' && en ? en : raw.slice(0, i).trim();
}
// [FORK] Notas no idioma de quem lê (revisão de 06/12/2026): o check guarda o corpo cru e cada leitura do status escolhe
// a parte do idioma atual, então trocar o idioma não espera o cache de 30 min do check.
// R3 (mesma revisão): o inglês das releases novas chega no asset RELEASE-NOTES.en.md e fica em notes.en; o marcador no
// corpo continua lido para as releases que já saíram assim.
function releaseNotesFor(notes, lang) {
  if (!notes) return null;
  const en = lang === 'en' && String(notes.en || '').trim();
  const p = parseReleaseNotes(en ? notes.en : notesForLang(notes.body, lang));
  return { notesMarkdown: p.raw, highlights: p.highlights, sections: p.sections };
}
const NOTES_EN_MAX_BYTES = 256 * 1024;
function selectNotesEnAsset(release) {
  if (!release || !Array.isArray(release.assets)) return null;
  const a = release.assets.find(x => x && x.name === 'RELEASE-NOTES.en.md');
  if (!a || (a.state && a.state !== 'uploaded')) return null;
  const size = Number(a.size);
  if (!Number.isSafeInteger(size) || size <= 0 || size > NOTES_EN_MAX_BYTES) return null;
  return a;
}
// Entradas do CHANGELOG.md com a versão em inglês por cima, quando o CHANGELOG.en.md tem aquela versão.
function mergeChangelogEntries(ptEntries, enEntries) {
  const en = new Map((enEntries || []).map(e => [e.version, e]));
  return (ptEntries || []).map(e => (en.get(e.version) && en.get(e.version).sections.length ? { ...en.get(e.version), date: e.date || en.get(e.version).date } : e));
}

function parseAllChangelogEntries(markdown) {
  const raw = String(markdown || '').replace(/\r\n/g, '\n');
  const lines = raw.split('\n');
  const entries = [];
  let cur = null;
  let buf = [];
  const flush = () => {
    if (!cur) return;
    const body = buf.join('\n').trim();
    const parsed = parseReleaseNotes(body);
    const firstSec = parsed.sections[0];
    entries.push({
      version: cur.version,
      date: cur.date,
      title: cur.title || (firstSec && firstSec.heading) || `Orbitals Game v${cur.version}`,
      sections: parsed.sections
    });
    cur = null;
    buf = [];
  };
  for (const line of lines) {
    const m = /^##\s+\[?v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\]?(?:\s*[·\-–—]\s*(.+))?$/.exec(line.trim());
    if (m) {
      flush();
      const tail = String(m[2] || '').trim();
      const dateMatch = /^(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})(?:\s*[·\-–—]\s*(.+))?$/.exec(tail);
      cur = {
        version: m[1],
        date: dateMatch ? dateMatch[1] : tail,
        title: dateMatch && dateMatch[2] ? dateMatch[2].trim() : ''
      };
      continue;
    }
    if (cur) buf.push(line);
  }
  flush();
  return entries;
}

function safeRelParts(entryName) {
  const s = String(entryName || '').replace(/\\/g, '/');
  if (!s || s.length > 400 || s.startsWith('/') || /^[a-z]:/i.test(s) || /[\x00-\x1f:*?"<>|]/.test(s)) return null;
  const parts = s.split('/').filter(x => x && x !== '.');
  if (!parts.length || parts.some(x => x === '..' || /[. ]$/.test(x))) return null;
  return parts;
}

async function readZipCentralDir(file, maxEntries = MAX_ZIP_ENTRIES) {
  const fh = await fsp.open(file, 'r');
  try {
    const size = (await fh.stat()).size;
    const tailLen = Math.min(size, 65557);
    const tail = Buffer.alloc(tailLen);
    await fh.read(tail, 0, tailLen, size - tailLen);
    let eocd = -1;
    for (let i = tailLen - 22; i >= 0; i--) {
      if (tail.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error(t('O arquivo baixado não é um pacote .zip válido.'));
    const count = tail.readUInt16LE(eocd + 10);
    const cdSize = tail.readUInt32LE(eocd + 12);
    const cdOff = tail.readUInt32LE(eocd + 16);
    if (count === 0xffff || cdOff === 0xffffffff || count > maxEntries || cdOff + cdSize > size) {
      throw new Error(t('Pacote .zip inválido ou excede o limite de arquivos permitido.'));
    }
    const cd = Buffer.alloc(cdSize);
    await fh.read(cd, 0, cdSize, cdOff);
    const entries = [];
    let p = 0;
    for (let i = 0; i < count; i++) {
      if (p + 46 > cd.length || cd.readUInt32LE(p) !== 0x02014b50) {
        throw new Error(t('Cabeçalho do pacote .zip corrompido.'));
      }
      const flags = cd.readUInt16LE(p + 8);
      const method = cd.readUInt16LE(p + 10);
      const crc = cd.readUInt32LE(p + 16);
      let csize = cd.readUInt32LE(p + 20);
      let usize = cd.readUInt32LE(p + 24);
      let off = cd.readUInt32LE(p + 42);
      const nl = cd.readUInt16LE(p + 28);
      const xl = cd.readUInt16LE(p + 30);
      const cl = cd.readUInt16LE(p + 32);
      const name = cd.subarray(p + 46, p + 46 + nl).toString(flags & 0x800 ? 'utf8' : 'latin1');
      const extra = cd.subarray(p + 46 + nl, p + 46 + nl + xl);
      if (usize === 0xffffffff || csize === 0xffffffff || off === 0xffffffff) {
        for (let q = 0; q + 4 <= extra.length;) {
          const id = extra.readUInt16LE(q);
          const len = extra.readUInt16LE(q + 2);
          if (id === 1) {
            let r = q + 4;
            if (usize === 0xffffffff) { usize = Number(extra.readBigUInt64LE(r)); r += 8; }
            if (csize === 0xffffffff) { csize = Number(extra.readBigUInt64LE(r)); r += 8; }
            if (off === 0xffffffff) { off = Number(extra.readBigUInt64LE(r)); }
            break;
          }
          q += 4 + len;
        }
      }
      entries.push({ name, flags, method, crc, csize, size: usize, off, dir: /[\\/]$/.test(name) });
      p += 46 + nl + xl + cl;
    }
    return entries;
  } finally {
    await fh.close();
  }
}

const crc32Fn = typeof zlib.crc32 === 'function' ? zlib.crc32 : null;

// opts.maxBytes / opts.maxEntries: a game update (Recompilações, recomp-manual.js) is bigger than the app's own package
async function extractZipSafe(zipFile, destDir, signal, opts = {}) {
  const maxBytes = Number(opts.maxBytes) > 0 ? Number(opts.maxBytes) : MAX_UNPACKED_BYTES;
  const entries = await readZipCentralDir(zipFile, Number(opts.maxEntries) > 0 ? Number(opts.maxEntries) : MAX_ZIP_ENTRIES);
  let totalUnpacked = 0;
  for (const e of entries) {
    const parts = safeRelParts(e.name);
    if (!parts) throw new Error(`Caminho inseguro recusado dentro do .zip: ${e.name}`);
    if (e.dir) continue;
    if (e.flags & 1) throw new Error(t('Pacote .zip protegido por senha não é suportado.'));
    if (e.method !== 0 && e.method !== 8) throw new Error(t('Método de compressão do .zip não suportado.'));
    totalUnpacked += e.size;
    if (totalUnpacked > maxBytes) throw new Error(t('Pacote .zip excede o tamanho máximo descompactado.'));
  }

  const root = path.resolve(destDir);
  await fsp.mkdir(root, { recursive: true });
  const relFiles = [];
  const fh = await fsp.open(zipFile, 'r');
  try {
    let idx = 0;
    for (const e of entries) {
      if (e.dir) continue;
      if (signal && signal.aborted) {
        const err = new Error(t('Download/atualização cancelada.'));
        err.code = 'CANCELED';
        throw err;
      }
      const parts = safeRelParts(e.name);
      const target = path.join(root, ...parts);
      if (!target.toLowerCase().startsWith(root.toLowerCase() + path.sep)) {
        throw new Error(t('Tentativa de escrita fora da pasta de atualização bloqueada.'));
      }
      const lh = Buffer.alloc(30);
      await fh.read(lh, 0, 30, e.off);
      if (lh.readUInt32LE(0) !== 0x04034b50) throw new Error('Entrada local do .zip corrompida.');
      const dataStart = e.off + 30 + lh.readUInt16LE(26) + lh.readUInt16LE(28);
      await fsp.mkdir(path.dirname(target), { recursive: true });

      let written = 0;
      let crc = 0;
      const meter = new Transform({
        transform(chunk, _enc, cb) {
          written += chunk.length;
          if (written > e.size) return cb(new Error('Arquivo no .zip maior que o declarado.'));
          if (crc32Fn) crc = crc32Fn(chunk, crc);
          cb(null, chunk);
        }
      });
      const srcStream = e.csize > 0
        ? fs.createReadStream(null, { fd: fh.fd, autoClose: false, start: dataStart, end: dataStart + e.csize - 1 })
        : Readable.from([]);
      try {
        await pipeline(srcStream, ...(e.method === 8 ? [zlib.createInflateRaw()] : []), meter, fs.createWriteStream(target), ...(signal ? [{ signal }] : [])); // cancelar vale no meio de um arquivo grande
      } catch (err) {
        if (signal && signal.aborted) throw Object.assign(new Error(t('Download/atualização cancelada.')), { code: 'CANCELED' });
        throw err;
      }
      if (written !== e.size || (crc32Fn && (crc >>> 0) !== (e.crc >>> 0))) {
        throw new Error(`Falha de integridade CRC ao extrair ${parts.join('/')}.`);
      }
      relFiles.push(parts.join('/'));
      if (++idx % 40 === 0) await fsx.yieldNow();
    }
  } finally {
    await fh.close();
  }

  // Unwrap single root folder if archive was packed with a top-level folder (e.g. MeuHub/...)
  const tops = new Set(relFiles.map(r => r.split('/')[0]));
  if (tops.size === 1 && relFiles.every(r => r.includes('/'))) {
    const top = [...tops][0];
    if (!['main', 'renderer', 'shared', 'scripts'].includes(top.toLowerCase())) {
      return {
        root: path.join(root, top),
        files: relFiles.map(r => r.slice(top.length + 1))
      };
    }
  }
  return { root, files: relFiles };
}

function parseSha256Sums(text, fileName) {
  for (const line of String(text || '').split(/\r?\n/)) {
    const m = /^([0-9a-f]{64})\s+\*?(.+?)\s*$/i.exec(line.trim());
    if (m && path.basename(m[2].trim()) === fileName) return m[1].toLowerCase();
  }
  return '';
}

const psQuote = s => "'" + String(s).replace(/'/g, "''") + "'";

// A crashpad-handler of this exe whose app is gone still holds the exe open (another Electron app inherited it, see
// util/crashpad-env.js) and the copy below would fail. Only that process ends: never one whose app is still running.
function leftoverHandlerLines(appExe) {
  return [
    `$appExe = ${psQuote(appExe)}`,
    'try {',
    "  $left = @(Get-CimInstance Win32_Process -OperationTimeoutSec 15 -ErrorAction Stop | Where-Object { $_.ExecutablePath -ieq $appExe -and $_.CommandLine -like '*--type=crashpad-handler*' })",
    '  foreach ($h in $left) {',
    '    $owner = Get-Process -Id $h.ParentProcessId -ErrorAction SilentlyContinue',
    '    if ($owner -and $owner.Path -ieq $appExe) { continue }',
    '    $hp = Get-Process -Id $h.ProcessId -ErrorAction SilentlyContinue',
    '    if (-not $hp) { continue }',
    '    try {',
    '      $hp.Kill(); [void]$hp.WaitForExit(5000)',
    '      Write-Log ("Vigia de falhas antigo encerrado: " + $h.ProcessId)',
    '    } catch { Write-Log ("Vigia de falhas antigo continua aberto: " + $_.Exception.Message) }',
    '  }',
    '} catch { Write-Log ("Busca do vigia de falhas falhou: " + $_.Exception.Message) }'
  ];
}

function buildWindowsSwapScript(opts) {
  const {
    fromVer,
    toVer,
    pairs,
    keepDir,
    waitPid,
    stubPid,
    stubExe,
    appExe,
    relaunchExe,
    relaunchArgs,
    relaunchCwd,
    resultFile,
    logFile
  } = opts;

  const argListPs = Array.isArray(relaunchArgs) && relaunchArgs.length
    ? '@(' + relaunchArgs.map(psQuote).join(', ') + ')'
    : '@()';

  const lines = [
    '# Meu Hub self-update helper — runs once after Meu Hub exits, with full atomic rollback on error',
    "$ErrorActionPreference = 'Stop'",
    `$log = ${psQuote(logFile)}`,
    'function Write-Log([string]$m) { try { [IO.File]::AppendAllText($log, ((Get-Date).ToString("s") + " " + $m + "`r`n")) } catch {} }',
    `Write-Log ${psQuote(`Iniciando atualização automática: ${fromVer} -> ${toVer}`)}`,
    `try { $p = Get-Process -Id ${Number(waitPid) || 0} -ErrorAction Stop; [void]$p.WaitForExit(120000) } catch {}`,
    stubPid && stubExe
      ? `try { $sp = Get-Process -Id ${Number(stubPid)} -ErrorAction Stop; if ($sp.Path -and ($sp.Path -ieq ${psQuote(stubExe)})) { [void]$sp.WaitForExit(120000) } } catch {}`
      : '',
    'Start-Sleep -Milliseconds 650',
    ...(appExe ? leftoverHandlerLines(appExe) : []),
    'function Copy-WithRetry([string]$s, [string]$d) {',
    '  for ($k = 0; ; $k++) {',
    '    try {',
    '      $dir = [IO.Path]::GetDirectoryName($d)',
    '      if ($dir) { [void][IO.Directory]::CreateDirectory($dir) }',
    '      [IO.File]::Copy($s, $d, $true)',
    '      return',
    '    } catch {',
    '      if ($k -ge 35) { throw }',
    '      Start-Sleep -Milliseconds 400',
    '    }',
    '  }',
    '}',
    '$pairs = New-Object System.Collections.ArrayList',
    ...pairs.map(([src, dst], idx) => `[void]$pairs.Add(@(${psQuote(src)}, ${psQuote(dst)}, ${psQuote(path.join(keepDir, String(idx)))}))`),
    '$done = New-Object System.Collections.ArrayList',
    '$ok = $true; $err = ""',
    'try {',
    '  foreach ($p in $pairs) {',
    '    $existed = [IO.File]::Exists($p[1])',
    '    if ($existed) { Copy-WithRetry $p[1] $p[2] }',
    '    [void]$done.Add(@($p[1], $p[2], $existed))',
    '    Copy-WithRetry $p[0] $p[1]',
    '  }',
    '  Write-Log ("Atualizados " + $pairs.Count + " arquivo(s) com sucesso")',
    '} catch {',
    '  $ok = $false; $err = $_.Exception.Message',
    '  Write-Log ("Falha ao aplicar atualização, revertendo arquivos: " + $err)',
    '  for ($i = $done.Count - 1; $i -ge 0; $i--) {',
    '    $d = $done[$i]',
    '    try {',
    '      if ($d[2]) { Copy-WithRetry $d[1] $d[0] }',
    '      elseif ([IO.File]::Exists($d[0])) { [IO.File]::Delete($d[0]) }',
    '    } catch { Write-Log ("Falha ao reverter " + $d[0]) }',
    '  }',
    '}',
    `$resJson = @{ ok = $ok; from = ${psQuote(fromVer)}; to = ${psQuote(toVer)}; error = [string]$err; at = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() } | ConvertTo-Json -Compress`,
    `try { [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName(${psQuote(resultFile)})); [IO.File]::WriteAllText(${psQuote(resultFile)}, $resJson, (New-Object System.Text.UTF8Encoding($false))) } catch { Write-Log ("Erro ao gravar result.json: " + $_.Exception.Message) }`,
    relaunchExe ? [
      'try {',
      `  $argsList = ${argListPs}`,
      '  if ($argsList.Count -gt 0) {',
      `    Start-Process -FilePath ${psQuote(relaunchExe)} -ArgumentList $argsList -WorkingDirectory ${psQuote(relaunchCwd)}`,
      '  } else {',
      `    Start-Process -FilePath ${psQuote(relaunchExe)} -WorkingDirectory ${psQuote(relaunchCwd)}`,
      '  }',
      '  Write-Log "Meu Hub reiniciado automaticamente"',
      '} catch { Write-Log ("Erro ao reabrir Meu Hub: " + $_.Exception.Message) }'
    ].join('\r\n') : '',
    'if ($PSCommandPath) { try { [IO.File]::Delete($PSCommandPath) } catch {} }'
  ].filter(Boolean);

  return lines.join('\r\n') + '\r\n';
}

function defaultConfig() {
  return {
    repo: DEFAULT_REPO,
    checkOnStartup: true,
    includePrereleases: true,
    // [FORK] Nightling (docs/NIGHTLING-PLAN.md): off by default. includePrereleases above stays only for
    // compatibility with configs written before the channel existed; the check now reads cfg.nightling.
    nightling: false,
    githubToken: ''
  };
}

function createAutoUpdaterManager(opts = {}) {
  const {
    dataDir,
    appRoot,
    currentVersion = '1.0.0',
    isPackaged = false,
    execPath = process.execPath,
    argv = process.argv,
    portableExe = process.env.PORTABLE_EXECUTABLE_FILE || '',
    // [FORK] App instalado (docs/APP-INSTALADO-PLAN.md): 'source' (código), 'portable' (o .exe que se descompacta) ou
    // 'pasta' (o build em pasta, instalado em %LOCALAPPDATA%\Programs). Cada um só aceita o próprio pacote.
    installKind: installKindOpt = '',
    isGameRunning = () => false,
    flushConfig = () => {},
    quitApp = () => {},
    onStateChanged = () => {},
    apiBaseUrl = 'https://api.github.com',
    siteManifestUrl = DEFAULT_SITE_MANIFEST,
    siteNightlingManifestUrl = '',
    allowedHosts = ALLOWED_GITHUB_HOSTS,
    allowHttpForTests = false,
    spawnHelper = true,
    log = () => {}
  } = opts;
  const installKind = !isPackaged ? 'source' : installKindOpt === 'pasta' ? 'pasta' : 'portable';
  const nightlingManifestUrl = siteNightlingManifestUrl || nightlingManifestFor(siteManifestUrl);

  const configFile = path.join(dataDir, 'updater-config.json');
  const updateRoot = path.join(dataDir, 'update-fork');
  const resultFile = path.join(updateRoot, 'last-result.json');
  const helperLogFile = path.join(updateRoot, 'updater-helper.log');

  let cfg = defaultConfig();
  try {
    if (fs.existsSync(configFile)) {
      const raw = JSON.parse(fs.readFileSync(configFile, 'utf8'));
      if (raw && typeof raw === 'object') {
        if (typeof raw.repo === 'string' && REPO_RE.test(raw.repo.trim())) cfg.repo = raw.repo.trim();
        if (typeof raw.checkOnStartup === 'boolean') cfg.checkOnStartup = raw.checkOnStartup;
        if (typeof raw.includePrereleases === 'boolean') cfg.includePrereleases = raw.includePrereleases;
        if (typeof raw.nightling === 'boolean') cfg.nightling = raw.nightling;
        if (typeof raw.githubToken === 'string') cfg.githubToken = raw.githubToken.trim().slice(0, 256);
      }
    }
  } catch (e) {
    log('[fork:updater] failed reading updater-config.json:', e.message);
  }

  let cachedGhCliToken = null;
  let ghCliProbed = false;
  let lastCheck = null;
  let abortCtrl = null;
  let stagedReady = null; // { version, stageDir, pairs, assetName, assetSize }
  let bgPrepTimer = null;
  let bgPrepRunning = false;
  const singleCheck = fsx.singleFlight();

  let status = {
    state: 'idle', // 'idle' | 'checking' | 'available' | 'up-to-date' | 'downloading' | 'unpacking' | 'backing-up' | 'restarting' | 'error'
    currentVersion,
    latestVersion: currentVersion,
    hasUpdate: false,
    releaseTitle: '',
    publishedAt: '',
    releaseUrl: '',
    notesMarkdown: '',
    highlights: [],
    sections: [],
    assetName: '',
    assetSize: 0,
    downloadedBytes: 0,
    pct: 0,
    error: '',
    checkedAt: 0,
    mode: installKind
  };

  function withNotes(s) {
    const n = lastCheck && releaseNotesFor(lastCheck.notes, i18n.atual());
    return n ? { ...s, ...n } : { ...s };
  }
  function emitStatus(patch) {
    status = { ...status, ...patch };
    try { onStateChanged({ ...status }); } catch (e) { log('[fork:updater] onStateChanged error:', e.message); }
    return { ...status };
  }

  async function saveConfig(patch = {}) {
    if (typeof patch.repo === 'string' && REPO_RE.test(patch.repo.trim())) cfg.repo = patch.repo.trim();
    if (typeof patch.checkOnStartup === 'boolean') cfg.checkOnStartup = patch.checkOnStartup;
    if (typeof patch.includePrereleases === 'boolean') cfg.includePrereleases = patch.includePrereleases;
    if (typeof patch.nightling === 'boolean' && patch.nightling !== cfg.nightling) {
      cfg.nightling = patch.nightling;
      // [FORK] o canal mudou: a checagem guardada pode ser de uma Nightling; nunca instalar dela
      lastCheck = null;
      if (!['downloading', 'unpacking', 'backing-up', 'restarting'].includes(status.state)) emitStatus({ state: 'idle', hasUpdate: false, latestVersion: '' });
    }
    if (typeof patch.githubToken === 'string') cfg.githubToken = patch.githubToken.trim().slice(0, 256);
    await fsx.writeJsonAtomic(configFile, cfg, true);
    return getPublicConfig();
  }

  function getPublicConfig() {
    return {
      repo: cfg.repo,
      checkOnStartup: cfg.checkOnStartup,
      includePrereleases: cfg.includePrereleases,
      nightling: cfg.nightling,
      hasCustomToken: !!cfg.githubToken
    };
  }

  async function resolveAuthToken() {
    if (cfg.githubToken) return cfg.githubToken;
    const envTok = process.env.MEUHUB_GH_TOKEN || process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
    if (envTok) return envTok.trim();
    if (ghCliProbed) return cachedGhCliToken || '';
    ghCliProbed = true;

    const ghCandidates = [
      'gh',
      appRoot ? path.resolve(appRoot, '..', 'tools', 'gh', 'bin', 'gh.exe') : '',
      path.join(process.env.ProgramFiles || 'C:\\Program Files', 'GitHub CLI', 'gh.exe')
    ].filter(Boolean);

    for (const bin of ghCandidates) {
      try {
        const tok = await new Promise((resolve, reject) => {
          execFile(bin, ['auth', 'token'], { windowsHide: true, timeout: 4000 }, (err, stdout) => {
            if (err) return reject(err);
            resolve(String(stdout || '').trim());
          });
        });
        if (tok && tok.length >= 16) {
          cachedGhCliToken = tok;
          return tok;
        }
      } catch {
        // try next candidate silently
      }
    }
    return '';
  }

  function isHostAllowed(u) {
    if (u.username || u.password) return false;
    const okHost = allowedHosts.some(rx => (rx instanceof RegExp ? rx.test(u.hostname) : String(rx).toLowerCase() === u.hostname.toLowerCase()));
    if (!okHost) return false;
    if (u.protocol === 'https:') return true;
    return u.protocol === 'http:' && allowHttpForTests;
  }

  function httpGetFollow(targetUrl, { headers = {}, token = '', signal = null, holder = null, timeout = 25000 }, hops = 0) {
    return new Promise((resolve, reject) => {
      let u;
      try { u = new URL(targetUrl); } catch { return reject(new Error(t('URL de atualização inválida.'))); }
      if (!isHostAllowed(u)) {
        return reject(new Error(t('Host não autorizado bloqueado pelo atualizador: {host}', { host: u.hostname })));
      }

      const reqHeaders = {
        'User-Agent': `MeuHub/${currentVersion}`,
        ...headers
      };
      // Only attach Authorization to GitHub API / github.com itself, NEVER to signed CDN redirect hosts (objects.githubusercontent.com)
      const isApiOrMain = /^(api\.)?github\.com$/i.test(u.hostname) || allowHttpForTests;
      if (token && isApiOrMain) {
        reqHeaders.Authorization = `Bearer ${token}`;
      }

      const mod = u.protocol === 'http:' ? http : https;
      const req = mod.get(u, { headers: reqHeaders }, res => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode)) {
          res.resume();
          if (hops >= 6 || !res.headers.location) {
            return reject(new Error('Redirecionamentos excessivos ao contactar o GitHub.'));
          }
          let nextUrl;
          try { nextUrl = new URL(res.headers.location, u).toString(); } catch {
            return reject(new Error(t('Endereço de redirecionamento inválido.')));
          }
          return httpGetFollow(nextUrl, { headers, token, signal, holder, timeout }, hops + 1).then(resolve, reject);
        }
        resolve(res);
      });

      if (holder) holder.req = req;
      req.on('error', e => {
        if (signal && signal.aborted) {
          const ce = new Error(t('Operação cancelada.'));
          ce.code = 'CANCELED';
          return reject(ce);
        }
        reject(e);
      });
      req.setTimeout(timeout, () => req.destroy(new Error('Tempo esgotado ao conectar ao GitHub.')));
    });
  }

  async function fetchReleasesJson() {
    const endpoint = `${apiBaseUrl.replace(/\/+$/, '')}/repos/${cfg.repo}/releases?per_page=60`; // [FORK] Nightlings em série não podem esconder a última estável
    const tok = await resolveAuthToken();

    const attempt = async authTok => {
      const res = await httpGetFollow(endpoint, {
        headers: { Accept: 'application/vnd.github+json' },
        token: authTok,
        timeout: 15000
      });
      let body = '';
      res.setEncoding('utf8');
      for await (const chunk of res) {
        body += chunk;
        if (body.length > 3 * 1024 * 1024) {
          res.destroy();
          throw new Error('Resposta da API do GitHub excedeu o limite.');
        }
      }
      if (res.statusCode !== 200) {
        const err = new Error(`GitHub respondeu HTTP ${res.statusCode}`);
        err.statusCode = res.statusCode;
        throw err;
      }
      return { list: JSON.parse(body), usedToken: authTok };
    };

    // [FORK] Repositório público: tenta a API do GitHub direto mesmo sem token; o site fica como fallback se o GitHub falhar (rate limit / rede).
    try {
      return await attempt(tok);
    } catch (err) {
      // If a stale token caused 401/403 on a public repo, retry unauthenticated!
      if (tok && (err.statusCode === 401 || err.statusCode === 403)) {
        cachedGhCliToken = '';
        try { return await attempt(''); } catch (e2) { if (!siteManifestUrl) throw e2; }
      } else if (!siteManifestUrl) {
        throw err;
      }
      log('[fork:updater] GitHub check failed (' + err.message + '), using the site channel');
      return fetchSiteRelease();
    }
  }

  // latest.json from the site, shaped as a one-item GitHub releases list so the rest of the flow stays the same.
  function parseSiteManifest(body, manifestUrl, prerelease) {
    const m = JSON.parse(body);
    const ver = String((m && m.versao) || '').replace(/^v/i, '');
    if (!SAFE_VER_RE.test(ver)) throw new Error(t('Manifesto de atualização do site inválido.'));
    // The manifest is the only anchor of this channel: a package is accepted only from the site itself, never from
    // another host on the allow list (any public GitHub repo would pass it).
    const siteOrigin = new URL(manifestUrl).origin;
    const sameOrigin = u => { try { return new URL(u).origin === siteOrigin; } catch { return false; } };
    const assets = [];
    for (const k of ['windows', 'fonte', 'pasta']) { // ('pasta': o app em pasta; o site ainda não publica, APP-INSTALADO-PLAN P3)
      const a = m[k];
      if (!a || typeof a.url !== 'string' || !sameOrigin(a.url) || typeof a.arquivo !== 'string' || !/^[0-9a-f]{64}$/i.test(String(a.sha256 || ''))) continue;
      assets.push({
        name: a.arquivo,
        size: Number(a.tamanho),
        url: a.url,
        browser_download_url: a.url,
        digest: 'sha256:' + String(a.sha256).toLowerCase(),
        state: 'uploaded'
      });
    }
    return {
      tag_name: 'v' + ver,
      name: `Orbitals Game v${ver}`,
      body: String(m.notas || ''),
      published_at: String(m.publicadaEm || ''),
      html_url: siteOrigin,
      draft: false,
      prerelease: !!prerelease,
      assets
    };
  }

  async function fetchSiteManifest(manifestUrl, prerelease) {
    const res = await httpGetFollow(manifestUrl, { headers: { Accept: 'application/json' }, timeout: 15000 });
    let body = '';
    res.setEncoding('utf8');
    for await (const chunk of res) {
      body += chunk;
      if (body.length > 512 * 1024) { res.destroy(); throw new Error(t('Resposta do site de atualizações excedeu o limite.')); }
    }
    if (res.statusCode !== 200) {
      const err = new Error(t('Site de atualizações respondeu HTTP {status}', { status: res.statusCode }));
      err.statusCode = res.statusCode;
      err.site = true;
      throw err;
    }
    return parseSiteManifest(body, manifestUrl, prerelease);
  }

  async function fetchSiteRelease() {
    const stable = await fetchSiteManifest(siteManifestUrl, false);
    const list = [stable];
    // [FORK] Nightling channel: requested only with the flag on; a missing/invalid manifest never breaks the stable check.
    if (cfg.nightling && nightlingManifestUrl) {
      try {
        list.push(await fetchSiteManifest(nightlingManifestUrl, true));
      } catch (e) {
        log('[fork:updater] Nightling manifest failed (' + e.message + '), stable channel only');
      }
    }
    return { list, usedToken: '' };
  }

  function selectReleaseAsset(release) {
    if (!release || !Array.isArray(release.assets)) return null;
    const ver = String(release.tag_name || '').replace(/^v/i, '');
    if (!SAFE_VER_RE.test(ver)) return null;

    const sumsAsset = release.assets.find(a => a && typeof a.name === 'string' && /^SHA256SUMS(\.txt)?$/i.test(a.name) && Number(a.size) > 0 && Number(a.size) < 65536);

    const winRe = /^(?:OrbitalsGame|MeuHub|Boxshelf)-(.+)-windows\.zip$/i;
    const srcRe = /^(?:OrbitalsGame|MeuHub|Boxshelf)-(.+)-source\.zip$/i;
    const pastaRe = /^OrbitalsGame-(.+)-windows-pasta\.zip$/i;
    // The packaged app runs from its asar: a source package unpacked next to the exe changes nothing and the same
    // update would come back forever. So the portable app only takes the windows package, and the folder app
    // (APP-INSTALADO-PLAN) only its folder package: the portable exe dropped in its folder would bring back the slow start.
    const order = installKind === 'pasta' ? [pastaRe] : isPackaged ? [winRe] : [srcRe, winRe];

    for (const rx of order) {
      for (const a of release.assets) {
        if (!a || typeof a.name !== 'string') continue;
        if (a.state && a.state !== 'uploaded') continue;
        const m = rx.exec(a.name);
        if (!m || m[1] !== ver) continue;
        const size = Number(a.size);
        if (!Number.isSafeInteger(size) || size < 64 || size > MAX_DOWNLOAD_BYTES) continue;
        const dig = /^sha256:([0-9a-f]{64})$/i.exec(String(a.digest || ''));
        const isSourcePkg = srcRe.test(a.name);
        return {
          id: a.id,
          name: a.name,
          size,
          kind: isSourcePkg ? 'source' : rx === pastaRe ? 'pasta' : 'windows',
          apiUrl: a.url || a.browser_download_url,
          browserUrl: a.browser_download_url || a.url,
          sha256: dig ? dig[1].toLowerCase() : '',
          sumsApiUrl: sumsAsset ? (sumsAsset.url || sumsAsset.browser_download_url) : '',
          sumsBrowserUrl: sumsAsset ? (sumsAsset.browser_download_url || sumsAsset.url) : '',
          version: ver,
          tag: String(release.tag_name || '')
        };
      }
    }
    return null;
  }

  async function checkForUpdates({ force = false } = {}) {
    if (['downloading', 'unpacking', 'backing-up', 'restarting'].includes(status.state)) {
      return { ...status };
    }
    if (!force && lastCheck && Date.now() - lastCheck.checkedAt < 30 * 60 * 1000) {
      return withNotes(status);
    }

    return singleCheck('check', async () => {
      emitStatus({ state: 'checking', error: '' });
      try {
        const { list, usedToken } = await fetchReleasesJson();
        const valid = (Array.isArray(list) ? list : [])
          .filter(r => r && !r.draft && (cfg.nightling || !isPrereleaseRelease(r)) && parseSemver(r.tag_name))
          .sort((a, b) => compareSemver(b.tag_name, a.tag_name));

        const now = Date.now();
        if (!valid.length) {
          lastCheck = { checkedAt: now, release: null, asset: null, token: usedToken };
          log('[fork:updater] check ok: no releases published yet');
          return emitStatus({
            state: 'up-to-date',
            latestVersion: currentVersion,
            hasUpdate: false,
            checkedAt: now,
            error: ''
          });
        }

        // Prefer latest release that has a compatible asset, otherwise latest tag overall
        const best = valid.find(r => selectReleaseAsset(r)) || valid[0];
        const latestVer = String(best.tag_name || '').replace(/^v/i, '');
        const hasUpdate = compareSemver(latestVer, currentVersion) > 0;
        const asset = selectReleaseAsset(best);
        const notes = { body: String(best.body || '') };
        const enText = await fetchNotesEn(best, usedToken);
        if (enText) notes.en = enText;
        const parsedNotes = releaseNotesFor(notes, i18n.atual());

        lastCheck = { checkedAt: now, release: best, asset, token: usedToken, notes };
        log('[fork:updater] check ok: current', currentVersion, 'latest', latestVer, hasUpdate ? '(update available)' : '(up to date)');

        const alreadyStaged = !!(hasUpdate && asset && stagedReady && stagedReady.version === latestVer && (await fsx.isDir(stagedReady.stageDir)));
        const emitted = emitStatus({
          state: hasUpdate ? (alreadyStaged ? 'ready' : 'available') : 'up-to-date',
          stagedReady: alreadyStaged,
          currentVersion,
          latestVersion: latestVer,
          hasUpdate,
          releaseTitle: String(best.name || `Meu Hub v${latestVer}`),
          publishedAt: String(best.published_at || best.created_at || ''),
          releaseUrl: String(best.html_url || `https://github.com/${cfg.repo}/releases`),
          notesMarkdown: parsedNotes.notesMarkdown,
          highlights: parsedNotes.highlights,
          sections: parsedNotes.sections,
          assetName: asset ? asset.name : '',
          assetSize: asset ? asset.size : 0,
          pct: alreadyStaged ? 100 : 0,
          canAutoUpdate: !!asset,
          checkedAt: now,
          error: ''
        });
        if (hasUpdate && asset && !alreadyStaged && spawnHelper && process.platform === 'win32') {
          scheduleBackgroundPrepare();
        }
        return emitted;
      } catch (err) {
        log('[fork:updater] check failed:', err.message);
        return emitStatus({
          state: 'error',
          hasUpdate: false,
          error: err.statusCode === 404 && !err.site
            ? t('Repositório de releases ainda sem acesso público ou sem permissão nesta máquina.')
            : t('Não foi possível verificar atualizações: {erro}', { erro: err.message }),
          checkedAt: Date.now()
        });
      }
    });
  }

  async function downloadStreamToFile(urlToFetch, token, expectedSize, destFile, signal, onProgress) {
    const holder = {};
    const onAbort = () => {
      try {
        if (holder.req) {
          const ce = new Error('Download cancelado.');
          ce.code = 'CANCELED';
          holder.req.destroy(ce);
        }
      } catch (e) { log('[fork:updater] abort destroy failed:', e.message); }
    };
    if (signal) {
      if (signal.aborted) {
        const ce = new Error('Download cancelado.');
        ce.code = 'CANCELED';
        throw ce;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    const partFile = `${destFile}.${process.pid}.part`;
    try {
      await fsp.mkdir(path.dirname(destFile), { recursive: true });
      const res = await httpGetFollow(urlToFetch, {
        headers: { Accept: 'application/octet-stream' },
        token,
        signal,
        holder,
        timeout: 45000
      });
      if (res.statusCode !== 200) {
        res.resume();
        throw new Error(`Servidor de download respondeu HTTP ${res.statusCode}.`);
      }
      const lenHeader = res.headers['content-length'];
      if (expectedSize > 0 && lenHeader != null && Number(lenHeader) !== expectedSize) {
        res.resume();
        throw new Error('Tamanho do arquivo reportado pelo servidor difere da release.');
      }

      const hash = crypto.createHash('sha256');
      let got = 0;
      let lastTick = 0;
      const counter = new Transform({
        transform(chunk, _enc, cb) {
          got += chunk.length;
          if (expectedSize > 0 && got > expectedSize) {
            return cb(new Error('Download excedeu o tamanho esperado da release.'));
          }
          hash.update(chunk);
          const now = Date.now();
          if (onProgress && now - lastTick >= 140) {
            lastTick = now;
            try { onProgress(got, expectedSize); } catch (e) { log('[fork:updater] progress cb error:', e.message); }
          }
          cb(null, chunk);
        }
      });

      await pipeline(res, counter, fs.createWriteStream(partFile), signal ? { signal } : {});
      if (expectedSize > 0 && got !== expectedSize) {
        throw new Error('Download interrompido antes do fim. Tente novamente.');
      }
      const sha256 = hash.digest('hex');
      await fsp.rename(partFile, destFile);
      if (onProgress) onProgress(got, expectedSize);
      return { size: got, sha256 };
    } catch (err) {
      await fsp.unlink(partFile).catch(() => {});
      if (signal && signal.aborted) {
        const ce = new Error('Download cancelado.');
        ce.code = 'CANCELED';
        throw ce;
      }
      throw err;
    } finally {
      if (signal) signal.removeEventListener('abort', onAbort);
    }
  }

  // Novidades em inglês (R3): asset RELEASE-NOTES.en.md da release. Falhou ou não existe: fica o pt, sem erro no check.
  async function fetchNotesEn(release, token) {
    const a = selectNotesEnAsset(release);
    if (!a) return '';
    const url = token ? (a.url || a.browser_download_url) : (a.browser_download_url || a.url);
    if (!url) return '';
    try {
      const res = await httpGetFollow(url, { headers: { Accept: 'application/octet-stream' }, token, timeout: 15000 });
      if (res.statusCode !== 200) { res.resume(); log('[fork:updater] notas em inglês: HTTP', res.statusCode); return ''; }
      let text = '';
      res.setEncoding('utf8');
      for await (const chunk of res) {
        text += chunk;
        if (text.length > NOTES_EN_MAX_BYTES) { res.destroy(); log('[fork:updater] notas em inglês acima do teto'); return ''; }
      }
      return text.trim();
    } catch (e) {
      log('[fork:updater] notas em inglês falharam:', e.message);
      return '';
    }
  }

  async function fetchSumsHash(asset, token, signal) {
    if (asset.sha256) return asset.sha256;
    const url = token ? asset.sumsApiUrl : asset.sumsBrowserUrl;
    if (!url) return '';
    try {
      const res = await httpGetFollow(url, {
        headers: { Accept: 'application/octet-stream' },
        token,
        signal,
        timeout: 15000
      });
      if (res.statusCode !== 200) { res.resume(); return ''; }
      let txt = '';
      res.setEncoding('utf8');
      for await (const c of res) {
        txt += c;
        if (txt.length > 65536) { res.destroy(); return ''; }
      }
      return parseSha256Sums(txt, asset.name);
    } catch (e) {
      log('[fork:updater] SHA256SUMS fetch warning:', e.message);
      return '';
    }
  }

  function buildReplacementPlan(unpacked, assetKind) {
    const resolvedRoot = path.resolve(appRoot);
    const pairs = [];
    let foundExe = false;

    for (const rel of unpacked.files) {
      const parts = safeRelParts(rel);
      if (!parts) throw new Error(t('Arquivo inválido no pacote: {arquivo}', { arquivo: rel }));
      if (PROTECTED_TOP_DIRS.has(parts[0].toLowerCase())) continue;

      const src = path.join(unpacked.root, ...parts);
      if (assetKind === 'windows' && isPackaged && parts.length === 1 && /^(?:OrbitalsGame|Orbitals Game|MeuHub|Boxshelf).*\.exe$/i.test(parts[0])) {
        const targetExe = path.resolve(portableExe || execPath);
        pairs.push([src, targetExe]);
        foundExe = true;
        continue;
      }

      const dst = path.resolve(resolvedRoot, ...parts);
      if (!dst.toLowerCase().startsWith(resolvedRoot.toLowerCase() + path.sep)) {
        throw new Error('Arquivo do pacote apontou para fora da pasta do Meu Hub.');
      }
      // app em pasta: o exe do pacote vai para o lugar do exe que está rodando (a pasta do app é a raiz). Só entram
      // arquivos da raiz e as pastas do build (resources, locales): BIOS\, tools\ e afins ao lado do exe são do usuário
      if (assetKind === 'pasta' && parts.length > 1 && !PASTA_DIRS.has(parts[0].toLowerCase())) {
        throw new Error(t('Arquivo inválido no pacote: {arquivo}', { arquivo: rel }));
      }
      if (assetKind === 'pasta' && parts.length === 1 && dst.toLowerCase() === path.resolve(execPath).toLowerCase()) foundExe = true;
      pairs.push([src, dst]);
    }

    if (assetKind === 'pasta' && !foundExe) {
      throw new Error(t('O pacote Windows não contém o executável principal.'));
    }
    if (assetKind === 'windows' && isPackaged && !foundExe) {
      throw new Error(t('O pacote Windows não contém o executável principal.'));
    }
    if (!pairs.length) {
      throw new Error(t('Nenhum arquivo atualizável encontrado no pacote baixado.'));
    }
    return pairs;
  }

  async function createSafetyBackup(fromVer) {
    const stamp = `${String(fromVer).replace(/[^0-9A-Za-z.+-]/g, '_')}-${Date.now()}`;
    const backupDir = path.join(dataDir, 'backups', `pre-update-${stamp}`);
    await fsp.mkdir(path.join(backupDir, 'data'), { recursive: true });
    let count = 0;

    for (const name of USER_STATE_FILES) {
      const src = path.join(dataDir, name);
      if (await fsx.isFile(src)) {
        await fsx.copyVerified(src, path.join(backupDir, 'data', name));
        count++;
      }
    }
    await fsx.writeJsonAtomic(path.join(backupDir, 'manifest.json'), {
      app: 'Meu Hub',
      kind: 'pre-update-safety',
      version: fromVer,
      at: Date.now(),
      filesCount: count
    }, true);

    // Keep at most 4 pre-update backups so disk usage stays tiny
    try {
      const backupsRoot = path.join(dataDir, 'backups');
      const entries = await fsp.readdir(backupsRoot, { withFileTypes: true });
      const preDirs = entries
        .filter(e => e.isDirectory() && e.name.startsWith('pre-update-'))
        .map(e => e.name)
        .sort()
        .reverse();
      for (const oldName of preDirs.slice(4)) {
        await fsp.rm(path.join(backupsRoot, oldName), { recursive: true, force: true });
      }
    } catch (e) {
      log('[fork:updater] backup rotation warning:', e.message);
    }

    return { backupDir, count };
  }

  function computeRelaunchCommand() {
    if (isPackaged) {
      const exe = portableExe || execPath;
      const extraArgs = argv.slice(1).filter(a => a && !a.endsWith('.asar'));
      return { exe, args: extraArgs, cwd: appRoot };
    }
    // Unpackaged mode (e.g. Meu Hub.lnk -> electron.exe . --windowed)
    const passthrough = argv.slice(2).filter(Boolean);
    return {
      exe: execPath,
      args: ['.', ...passthrough],
      cwd: appRoot
    };
  }

  function launchDetachedWindowsHelper(psScriptContent) {
    const dir = path.join(os.tmpdir(), 'meuhub-updater');
    fs.mkdirSync(dir, { recursive: true });
    const scriptPath = path.join(dir, `meuhub-update-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}.ps1`);
    fs.writeFileSync(scriptPath, '\ufeff' + psScriptContent, 'utf8');

    if (!spawnHelper) return scriptPath;

    let psExe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    if (!fs.existsSync(psExe)) psExe = 'powershell.exe';
    const psArgs = ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-File'];

    if (!/[%"^&|<>!]/.test(scriptPath + psExe)) {
      spawn(process.env.ComSpec || 'cmd.exe', [`/d /s /c "start "" /b "${psExe}" ${psArgs.join(' ')} "${scriptPath}""`], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
        windowsVerbatimArguments: true
      }).unref();
    } else {
      spawn(psExe, [...psArgs, scriptPath], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true
      }).unref();
    }
    return scriptPath;
  }

  function scheduleBackgroundPrepare() {
    if (bgPrepTimer || bgPrepRunning) return;
    bgPrepTimer = setTimeout(() => {
      bgPrepTimer = null;
      prepareUpdateInBackground().catch(e => log('[fork:updater] background prepare skipped:', e && e.message));
    }, 3000);
    if (bgPrepTimer && bgPrepTimer.unref) bgPrepTimer.unref();
  }

  async function prepareUpdateInBackground() {
    if (bgPrepRunning || process.platform !== 'win32' || !spawnHelper) return null;
    if (isGameRunning()) return null;
    if (['downloading', 'unpacking', 'backing-up', 'restarting'].includes(status.state)) return null;
    if (!lastCheck || !lastCheck.release || compareSemver(status.latestVersion, currentVersion) <= 0) return null;
    if (!cfg.nightling && isPrereleaseRelease(lastCheck.release)) return null;
    const asset = lastCheck.asset || selectReleaseAsset(lastCheck.release);
    if (!asset) return null;
    if (stagedReady && stagedReady.version === asset.version && (await fsx.isDir(stagedReady.stageDir))) {
      return stagedReady;
    }

    const probeFile = path.join(appRoot, `.meuhub-write-check-${process.pid}`);
    try {
      await fsp.writeFile(probeFile, '');
      await fsp.unlink(probeFile);
    } catch {
      return null;
    }

    bgPrepRunning = true;
    abortCtrl = new AbortController();
    const signal = abortCtrl.signal;
    const stageDir = path.join(updateRoot, `stage-${asset.version.replace(/[^0-9A-Za-z.+-]/g, '_')}`);

    // antes de qualquer espera: um clique em atualizar agora usaria a mesma pasta
    emitStatus({
      state: 'downloading',
      background: true,
      stagedReady: false,
      stageStep: 1,
      stageTotal: 3,
      stageLabel: t('Baixando atualização em segundo plano…'),
      pct: 0,
      downloadedBytes: 0,
      assetName: asset.name,
      assetSize: asset.size,
      error: ''
    });

    try {
      const token = lastCheck.token || (await resolveAuthToken());
      await fsp.rm(stageDir, { recursive: true, force: true });
      await fsp.mkdir(stageDir, { recursive: true });
      const expectedHash = await fetchSumsHash(asset, token, signal);
      const downloadUrl = token ? asset.apiUrl : asset.browserUrl;
      const zipPath = path.join(stageDir, asset.name);

      log('[fork:updater] background pre-stage downloading', asset.name);
      const dl = await downloadStreamToFile(downloadUrl, token, asset.size, zipPath, signal, (got, total) => {
        const pct = total > 0 ? Math.min(99, Math.floor((got * 100) / total)) : 0;
        emitStatus({ state: 'downloading', background: true, stageStep: 1, stageTotal: 3, downloadedBytes: got, assetSize: total, pct });
      });

      if (!expectedHash || dl.sha256 !== expectedHash) { // sem o hash publicado, o pacote não é aceito
        throw new Error('Falha na verificação SHA-256 do pacote baixado.');
      }

      emitStatus({ state: 'unpacking', background: true, stageStep: 1, stageTotal: 3, stageLabel: t('Preparando arquivos em segundo plano…'), pct: 99, downloadedBytes: dl.size });
      const unpacked = await extractZipSafe(zipPath, path.join(stageDir, 'files'), signal);
      const pairs = buildReplacementPlan(unpacked, asset.kind);
      await fsp.unlink(zipPath).catch(() => {});

      stagedReady = { version: asset.version, stageDir, pairs, assetName: asset.name, assetSize: asset.size };
      log('[fork:updater] background pre-stage READY ->', asset.version);
      emitStatus({
        state: 'ready',
        background: false,
        stagedReady: true,
        stageStep: 2,
        stageTotal: 3,
        stageLabel: t('Atualização pronta · reinício rápido disponível'),
        pct: 100,
        downloadedBytes: dl.size,
        error: ''
      });
      return stagedReady;
    } catch (err) {
      await fsp.rm(stageDir, { recursive: true, force: true }).catch(() => {});
      emitStatus({
        state: status.hasUpdate ? 'available' : 'idle',
        background: false,
        stagedReady: false,
        pct: 0,
        downloadedBytes: 0,
        error: ''
      });
      log('[fork:updater] background pre-stage failed (will retry on demand):', err && err.message);
      return null;
    } finally {
      abortCtrl = null;
      bgPrepRunning = false;
    }
  }

  async function downloadAndInstall() {
    if (process.platform !== 'win32') {
      throw new Error(t('A auto-atualização integrada está disponível para Windows.'));
    }
    if (isGameRunning()) {
      throw new Error(t('Feche o jogo em execução antes de atualizar o Meu Hub.'));
    }
    if (['downloading', 'unpacking', 'backing-up', 'restarting'].includes(status.state)) {
      return { ...status };
    }

    if (!lastCheck || !lastCheck.release) {
      await checkForUpdates({ force: true });
    }
    if (!lastCheck || !lastCheck.release || compareSemver(status.latestVersion, currentVersion) <= 0) {
      throw new Error(t('Você já está na versão mais recente do Meu Hub.'));
    }
    if (!cfg.nightling && isPrereleaseRelease(lastCheck.release)) {
      lastCheck = null; // [FORK] canal Nightling desligado: pré-versão nunca é instalada
      throw new Error(t('Você já está na versão mais recente do Meu Hub.'));
    }
    const asset = lastCheck.asset || selectReleaseAsset(lastCheck.release);
    if (!asset) {
      throw new Error(t('A versão {v} ainda não possui pacote de atualização anexado na release.', { v: status.latestVersion }));
    }

    // Verify write permission to appRoot before downloading
    const probeFile = path.join(appRoot, `.meuhub-write-check-${process.pid}`);
    try {
      await fsp.writeFile(probeFile, '');
      await fsp.unlink(probeFile);
    } catch {
      throw new Error(t('O Meu Hub não tem permissão de escrita na própria pasta para se auto-atualizar.'));
    }

    const stageDir = path.join(updateRoot, `stage-${asset.version.replace(/[^0-9A-Za-z.+-]/g, '_')}`);
    if (bgPrepRunning) throw new Error(t('A atualização já está sendo baixada em segundo plano. Tente de novo em instantes.'));
    const usePreStaged = !!(stagedReady && stagedReady.version === asset.version && Array.isArray(stagedReady.pairs) && stagedReady.pairs.length && (await fsx.isDir(stagedReady.stageDir)));

    abortCtrl = new AbortController();
    const signal = abortCtrl.signal;
    const token = lastCheck.token || (await resolveAuthToken());

    try {
      let pairs;
      if (usePreStaged) {
        log('[fork:updater] using pre-staged update for fast restart ->', asset.version);
        pairs = stagedReady.pairs;
      } else {
        emitStatus({
          state: 'downloading',
          background: false,
          stageStep: 1,
          stageTotal: 3,
          stageLabel: t('Baixando e preparando arquivos…'),
          pct: 0,
          downloadedBytes: 0,
          assetName: asset.name,
          assetSize: asset.size,
          error: ''
        });

        await fsp.rm(stageDir, { recursive: true, force: true });
        await fsp.mkdir(stageDir, { recursive: true });

        const expectedHash = await fetchSumsHash(asset, token, signal);
        const downloadUrl = token ? asset.apiUrl : asset.browserUrl;
        const zipPath = path.join(stageDir, asset.name);

        log('[fork:updater] downloading', asset.name, `(${(asset.size / 1048576).toFixed(2)} MB)`);
        const dl = await downloadStreamToFile(downloadUrl, token, asset.size, zipPath, signal, (got, total) => {
          const pct = total > 0 ? Math.min(99, Math.floor((got * 100) / total)) : 0;
          emitStatus({ state: 'downloading', stageStep: 1, stageTotal: 3, downloadedBytes: got, assetSize: total, pct });
        });

        if (!expectedHash || dl.sha256 !== expectedHash) { // sem o hash publicado, o pacote não é aceito
          throw new Error('Falha na verificação SHA-256 do pacote baixado. Atualização abortada com segurança.');
        }

        emitStatus({ state: 'unpacking', stageStep: 1, stageTotal: 3, stageLabel: t('Verificando e extraindo nova versão…'), pct: 100, downloadedBytes: dl.size });
        const unpacked = await extractZipSafe(zipPath, path.join(stageDir, 'files'), signal);
        pairs = buildReplacementPlan(unpacked, asset.kind);
        await fsp.unlink(zipPath).catch(() => {});
      }

      if (isGameRunning()) {
        throw new Error('Um jogo foi iniciado durante o download. Feche o jogo antes de concluir a atualização.');
      }

      // Mandatory safety backup — abort if it fails!
      emitStatus({ state: 'backing-up', stageStep: 2, stageTotal: 3, stageLabel: t('Protegendo suas configurações…'), pct: 85 });
      try { flushConfig(); } catch (e) { log('[fork:updater] flushConfig warning:', e.message); }
      try {
        const bk = await createSafetyBackup(currentVersion);
        log('[fork:updater] safety backup created:', bk.count, 'state files in', bk.backupDir);
      } catch (bkErr) {
        log('[fork:updater] safety backup FAILED, aborting update:', bkErr.message);
        throw new Error(`Não foi possível criar o backup de segurança das configurações; nada foi alterado (${bkErr.message}).`);
      }

      await fsp.rm(resultFile, { force: true }).catch(() => {});
      const relaunch = computeRelaunchCommand();
      const script = buildWindowsSwapScript({
        fromVer: currentVersion,
        toVer: asset.version,
        pairs,
        keepDir: path.join(usePreStaged ? stagedReady.stageDir : stageDir, 'rollback'),
        waitPid: process.pid,
        stubPid: isPackaged && portableExe ? process.ppid : 0,
        stubExe: isPackaged ? portableExe : '',
        appExe: isPackaged ? execPath : '',
        relaunchExe: relaunch.exe,
        relaunchArgs: relaunch.args,
        relaunchCwd: relaunch.cwd,
        resultFile,
        logFile: helperLogFile
      });

      const helperPath = launchDetachedWindowsHelper(script);
      log('[fork:updater] helper launched, closing to apply update ->', asset.version);

      const finalState = emitStatus({
        state: 'restarting',
        stageStep: 3,
        stageTotal: 3,
        stageLabel: t('Aplicando atualização e reabrindo o Orbitals…'),
        pct: 100,
        latestVersion: asset.version,
        helperScriptPath: spawnHelper ? undefined : helperPath
      });

      stagedReady = null;
      if (spawnHelper) {
        setTimeout(() => {
          try { quitApp(); } catch (e) { log('[fork:updater] quitApp error:', e.message); }
        }, 450);
      }
      return finalState;
    } catch (err) {
      if (!usePreStaged) await fsp.rm(stageDir, { recursive: true, force: true }).catch(() => {});
      if (err && err.code === 'CANCELED') {
        log('[fork:updater] download canceled by user');
        return emitStatus({
          state: status.hasUpdate ? 'available' : 'idle',
          pct: 0,
          downloadedBytes: 0,
          error: ''
        });
      }
      log('[fork:updater] update failed:', err.message);
      emitStatus({
        state: 'error',
        error: err.message || 'Falha ao atualizar o Meu Hub.'
      });
      throw err;
    } finally {
      abortCtrl = null;
    }
  }

  function cancelDownload() {
    if (abortCtrl) abortCtrl.abort();
    return { ...status };
  }

  async function consumeLastUpdateResult() {
    const res = await fsx.readJson(resultFile, null);
    if (res) {
      await fsp.unlink(resultFile).catch(() => {});
      // Clean up temporary stage-* folders from the completed run
      try {
        const entries = await fsp.readdir(updateRoot, { withFileTypes: true });
        for (const e of entries) {
          if (e.isDirectory() && e.name.startsWith('stage-')) {
            await fsp.rm(path.join(updateRoot, e.name), { recursive: true, force: true });
          }
        }
      } catch (e) {
        log('[fork:updater] stage cleanup warning:', e.message);
      }
      log('[fork:updater] previous update result:', res.ok ? `${res.from} -> ${res.to} OK` : `FAILED: ${res.error}`);
    }
    return res;
  }

  async function getChangelog() {
    const changelogFile = path.join(appRoot, 'CHANGELOG.md');
    let entries = [];
    try {
      const md = await fsp.readFile(changelogFile, 'utf8');
      entries = parseAllChangelogEntries(md);
      if (i18n.atual() === 'en') {
        const mdEn = await fsp.readFile(path.join(appRoot, 'CHANGELOG.en.md'), 'utf8').catch(() => '');
        if (mdEn) entries = mergeChangelogEntries(entries, parseAllChangelogEntries(mdEn));
      }
    } catch (e) {
      if (e && e.code !== 'ENOENT') log('[fork:updater] changelog read failed:', e.message);
    }
    return {
      currentVersion: status.currentVersion || currentVersion || '1.0.0',
      latestVersion: status.latestVersion || (entries[0] && entries[0].version) || status.currentVersion || '',
      hasUpdate: !!status.hasUpdate,
      entries
    };
  }

  return {
    getState: () => ({ ...withNotes(status), config: getPublicConfig() }),
    getConfig: getPublicConfig,
    saveConfig,
    checkForUpdates,
    downloadAndInstall,
    cancelDownload,
    consumeLastUpdateResult,
    getChangelog
  };
}

module.exports = {
  createAutoUpdaterManager,
  compareSemver,
  parseReleaseNotes,
  parseAllChangelogEntries,
  notesForLang,
  releaseNotesFor,
  selectNotesEnAsset,
  mergeChangelogEntries,
  EN_MARKER,
  extractZipSafe,
  safeRelParts,
  buildWindowsSwapScript
};
