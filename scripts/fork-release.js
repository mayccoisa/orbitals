'use strict';
// [FORK] Meu Hub Release Builder & Publisher (scripts/fork-release.js)
// Builds official Orbitals release artifacts exclusively for mayccoisa/orbitals:
//   - MeuHub-<version>-source.zip   (fast self-update bundle for folder / dev-full.bat installs)
//   - MeuHub-<version>-windows.zip  (standalone portable MeuHub.exe bundle when built with --exe)
//   - OrbitalsGame-<version>-windows-pasta.zip  (the folder build, dist/win-unpacked, for the installed app)
//   - SHA256SUMS.txt                (cryptographic SHA-256 verification hashes)
//   - RELEASE-NOTES.md              (extracted from CHANGELOG.md for the GitHub Release & in-app modal)
//
// Usage:
//   node scripts/fork-release.js notes [version]
//   node scripts/fork-release.js pack [--exe]
//   node scripts/fork-release.js publish [newVersion] [--exe]
//   node scripts/fork-release.js nightling [--dry-run] [--exe]

// (o Node do dono é o Electron do projeto: o original-fs lê o app.asar do pacote em pasta como arquivo, não como pasta)
const fs = process.versions.electron ? require('original-fs') : require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { execFileSync, spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'dist', 'release');
const REPO = 'mayccoisa/orbitals';

const SOURCE_ALLOW_FILES = [
  'main.js',
  'preload.js',
  'preload-home.js',
  'preload-perf-overlay.js',
  'preload-wum.js',
  'package.json',
  'package-lock.json',
  'README.md',
  'CHANGELOG.md',
  'CHANGELOG.en.md',
  'guia.md',
  'LICENSE',
  'THIRD-PARTY-NOTICES.md',
  'dev-full.bat',
  'dev-window.bat',
  'build-exe.bat',
  'publish-release.bat',
  'Start Boxshelf.bat',
  'Start Boxshelf (window).bat',
  'Build Boxshelf.exe.bat'
];

const SOURCE_ALLOW_DIRS = ['main', 'renderer', 'shared', 'scripts'];
const SOURCE_SKIP_EXT = new Set(['.log', '.exe', '.dll', '.pdb', '.zip', '.7z', '.part', '.tmp', '.glb']);

// ---------- Pure-Node Streaming/Buffer ZIP Writer (Zero external deps, forward-slash UTF-8 paths) ----------

function dosDateTime(date = new Date()) {
  const yr = Math.max(1980, date.getFullYear());
  const dosTime = ((date.getHours() & 0x1f) << 11) | ((date.getMinutes() & 0x3f) << 5) | ((date.getSeconds() >> 1) & 0x1f);
  const dosDate = (((yr - 1980) & 0x7f) << 9) | (((date.getMonth() + 1) & 0x0f) << 5) | (date.getDate() & 0x1f);
  return { dosTime, dosDate };
}

function createZipFromEntries(entries, outZipPath) {
  // entries: [{ arcPath: 'main/fork/index.js', fullPath: 'F:\\...' }]
  fs.mkdirSync(path.dirname(outZipPath), { recursive: true });
  const fd = fs.openSync(outZipPath, 'w');
  const central = [];
  let offset = 0;

  try {
    for (const item of entries) {
      const arcName = String(item.arcPath).replace(/\\/g, '/').replace(/^\/+/, '');
      const nameBuf = Buffer.from(arcName, 'utf8');
      const raw = fs.readFileSync(item.fullPath);
      const st = fs.statSync(item.fullPath);
      const { dosTime, dosDate } = dosDateTime(st.mtime);
      const crc = zlib.crc32(raw) >>> 0;

      // Skip deflate on already-compressed media/binaries if deflate isn't smaller
      const deflated = raw.length > 0 ? zlib.deflateRawSync(raw, { level: 6 }) : raw;
      const useDeflate = raw.length > 0 && deflated.length < raw.length;
      const body = useDeflate ? deflated : raw;
      const method = useDeflate ? 8 : 0;
      const flags = 0x0800; // UTF-8 filename bit

      const lh = Buffer.alloc(30);
      lh.writeUInt32LE(0x04034b50, 0);
      lh.writeUInt16LE(20, 4);
      lh.writeUInt16LE(flags, 6);
      lh.writeUInt16LE(method, 8);
      lh.writeUInt16LE(dosTime, 10);
      lh.writeUInt16LE(dosDate, 12);
      lh.writeUInt32LE(crc, 14);
      lh.writeUInt32LE(body.length, 18);
      lh.writeUInt32LE(raw.length, 22);
      lh.writeUInt16LE(nameBuf.length, 26);
      lh.writeUInt16LE(0, 28);

      fs.writeSync(fd, lh);
      fs.writeSync(fd, nameBuf);
      if (body.length) fs.writeSync(fd, body);

      const cd = Buffer.alloc(46 + nameBuf.length);
      cd.writeUInt32LE(0x02014b50, 0);
      cd.writeUInt16LE(20, 4);
      cd.writeUInt16LE(20, 6);
      cd.writeUInt16LE(flags, 8);
      cd.writeUInt16LE(method, 10);
      cd.writeUInt16LE(dosTime, 12);
      cd.writeUInt16LE(dosDate, 14);
      cd.writeUInt32LE(crc, 16);
      cd.writeUInt32LE(body.length, 20);
      cd.writeUInt32LE(raw.length, 24);
      cd.writeUInt16LE(nameBuf.length, 28);
      cd.writeUInt16LE(0, 30);
      cd.writeUInt16LE(0, 32);
      cd.writeUInt16LE(0, 34);
      cd.writeUInt16LE(0, 36);
      cd.writeUInt32LE(0, 38);
      cd.writeUInt32LE(offset, 42);
      nameBuf.copy(cd, 46);
      central.push(cd);

      offset += lh.length + nameBuf.length + body.length;
    }

    const cdStart = offset;
    for (const cd of central) {
      fs.writeSync(fd, cd);
      offset += cd.length;
    }
    const cdSize = offset - cdStart;

    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(central.length, 8);
    eocd.writeUInt16LE(central.length, 10);
    eocd.writeUInt32LE(cdSize, 12);
    eocd.writeUInt32LE(cdStart, 16);
    eocd.writeUInt16LE(0, 20);
    fs.writeSync(fd, eocd);
  } finally {
    fs.closeSync(fd);
  }
}

function sha256File(filePath) {
  const h = crypto.createHash('sha256');
  h.update(fs.readFileSync(filePath));
  return h.digest('hex');
}

function collectDirEntries(rootDir, relPrefix) {
  const out = [];
  const fullDir = path.join(rootDir, relPrefix);
  if (!fs.existsSync(fullDir)) return out;
  const walk = dir => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      const rel = path.relative(rootDir, full).replace(/\\/g, '/');
      if (ent.isDirectory()) {
        if (ent.name === 'node_modules' || ent.name === 'data' || ent.name === 'dist' || ent.name.startsWith('.')) continue;
        walk(full);
      } else if (ent.isFile()) {
        const ext = path.extname(ent.name).toLowerCase();
        if (SOURCE_SKIP_EXT.has(ext)) continue;
        out.push({ arcPath: rel, fullPath: full });
      }
    }
  };
  walk(fullDir);
  return out;
}

// [FORK] Notas em inglês da versão (M8): a seção do CHANGELOG.en.md, no mesmo formato do CHANGELOG.md.
// Vazio quando a versão não tem inglês; aí o app mostra o português para todo mundo.
function extractChangelogSectionEn(version) {
  const ver = String(version || '').replace(/^v/i, '').trim();
  const p = path.join(ROOT, 'CHANGELOG.en.md');
  if (!fs.existsSync(p)) return '';
  const lines = fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n').split('\n');
  const head = l => (/^##\s+\[?v?([0-9A-Za-z.+-]+)\]?/.exec(l.trim()) || [])[1];
  const start = lines.findIndex(l => head(l) === ver);
  if (start < 0) return '';
  let end = lines.findIndex((l, i) => i > start && head(l));
  if (end < 0) end = lines.length;
  const body = lines.slice(start + 1, end).join('\n').trim();
  return body ? `## Orbitals Game v${ver}\n\n${body}\n` : '';
}

function extractChangelogSection(version) {
  const ver = String(version || '').replace(/^v/i, '').trim();
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const releaseName = ver === pkg.version ? (pkg.productName || 'Orbitals Game') : 'Meu Hub';
  const changelogPath = path.join(ROOT, 'CHANGELOG.md');
  if (fs.existsSync(changelogPath)) {
    const txt = fs.readFileSync(changelogPath, 'utf8').replace(/\r\n/g, '\n');
    const lines = txt.split('\n');
    let start = -1;
    let end = lines.length;
    for (let i = 0; i < lines.length; i++) {
      const m = /^##\s+\[?v?([0-9A-Za-z.+-]+)\]?/.exec(lines[i].trim());
      if (m) {
        if (start < 0 && m[1] === ver) {
          start = i + 1;
        } else if (start >= 0) {
          end = i;
          break;
        }
      }
    }
    if (start >= 0) {
      const body = lines.slice(start, end).join('\n').trim();
      if (body) return `## ${releaseName} v${ver}\n\n${body}\n`;
    }
  }

  // Fallback: generate release notes from recent git commits
  try {
    const tags = execFileSync('git', ['tag', '--sort=-creatordate'], { cwd: ROOT, encoding: 'utf8' })
      .split(/\r?\n/)
      .map(s => s.trim())
      .filter(t => t && t !== `v${ver}`);
    const range = tags[0] ? `${tags[0]}..HEAD` : '-n 12';
    const gitArgs = tags[0] ? ['log', range, '--pretty=format:- %s'] : ['log', '-n', '12', '--pretty=format:- %s'];
    const logLines = execFileSync('git', gitArgs, { cwd: ROOT, encoding: 'utf8' }).trim();
    if (logLines) {
      return `## ${releaseName} v${ver}\n\n### Novidades desta versão\n${logLines}\n`;
    }
  } catch {
    // git log optional
  }
  return `## ${releaseName} v${ver}\n\n### Novidades desta versão\n- Melhorias gerais de desempenho, estabilidade e recursos do ${releaseName}.\n`;
}

function findBuiltPortableExe(expectedVer = '') {
  const distDir = path.join(ROOT, 'dist');
  if (!fs.existsSync(distDir)) return '';
  const verNeedle = String(expectedVer || '').replace(/^v/i, '').trim();
  const files = fs.readdirSync(distDir)
    .filter(f => /\.exe$/i.test(f) && !/unins/i.test(f))
    .filter(f => !verNeedle || f.includes(verNeedle))
    .map(f => ({ f, full: path.join(distDir, f), mtime: fs.statSync(path.join(distDir, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  return files[0] ? files[0].full : '';
}

// [FORK] App em pasta (docs/APP-INSTALADO-PLAN.md): dist/win-unpacked do mesmo build, só se a versão dentro do
// app.asar for a desta release (uma pasta velha de outro build não sai com o número novo). Devolve as entradas do zip.
function folderBuildEntries(expectedVer, distDir = path.join(ROOT, 'dist')) {
  const dir = path.join(distDir, 'win-unpacked');
  const asarFile = path.join(dir, 'resources', 'app.asar');
  if (!fs.existsSync(path.join(dir, 'Orbitals Game.exe')) || !fs.existsSync(asarFile)) return null;
  let ver = '';
  try { ver = String(JSON.parse(require('@electron/asar').extractFile(asarFile, 'package.json').toString('utf8')).version || ''); }
  catch (e) { throw new Error(`[release] não deu para ler a versão do app em pasta (${e.message}); sem o pacote em pasta o app instalado não atualiza.`); }
  if (ver !== String(expectedVer).replace(/^v/i, '')) throw new Error(`[release] dist/win-unpacked é da v${ver}, não da v${expectedVer}; refaça o build: sem o pacote em pasta o app instalado não atualiza.`);
  const out = [];
  const walk = rel => {
    for (const ent of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      const r = rel ? `${rel}/${ent.name}` : ent.name;
      if (ent.isDirectory()) {
        if (rel === '' && /^(data|update-fork)$/i.test(ent.name)) continue; // nunca leva dados de um teste
        // Só a raiz, resources\ e locales\: a mesma lista que o atualizador aceita (auto-updater.js). Outra pasta (Custom themes\ de um teste) recusaria a atualização em todo app em pasta.
        if (rel === '' && !/^(resources|locales)$/i.test(ent.name)) throw new Error(`[release] pasta inesperada em dist/win-unpacked: ${ent.name}\. O atualizador recusaria o pacote; apague e refaça o build.`);
        walk(r);
      }
      else out.push({ arcPath: `OrbitalsGame/${r}`, fullPath: path.join(dir, ...r.split('/')) });
    }
  };
  walk('');
  return out;
}

// [FORK] Notas da release por idioma (R3, revisão de 06/12/2026). O corpo bilíngue com <!-- en --> aparecia duplicado
// nos clientes até a v1.27.0, que mostram o corpo inteiro; por isso o corpo é só pt e o inglês sai num asset à parte.
function releaseNotesFiles(pt, en) {
  const files = [{ name: 'RELEASE-NOTES.md', content: String(pt || '') }];
  if (String(en || '').trim()) files.push({ name: 'RELEASE-NOTES.en.md', content: String(en) });
  return files;
}

function packRelease({ buildExe = false } = {}) {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const ver = String(pkg.version || '1.0.0').trim();
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  if (buildExe) {
    console.log(`[release] Building Windows portable .exe for v${ver}...`);
    const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const localNodeDir = path.resolve(ROOT, '..', 'tools', 'node');
    const npmBin = fs.existsSync(path.join(localNodeDir, npmCmd)) ? path.join(localNodeDir, npmCmd) : npmCmd;
    execFileSync(npmBin, ['run', 'dist'], { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' });
  }

  // 1. Always build OrbitalsGame-<ver>-source.zip (used by folder / dev-full.bat installations)
  const srcEntries = [];
  for (const f of SOURCE_ALLOW_FILES) {
    const full = path.join(ROOT, f);
    if (fs.existsSync(full) && fs.statSync(full).isFile()) {
      srcEntries.push({ arcPath: f, fullPath: full });
    }
  }
  for (const d of SOURCE_ALLOW_DIRS) {
    srcEntries.push(...collectDirEntries(ROOT, d));
  }
  const srcZipName = `OrbitalsGame-${ver}-source.zip`;
  const srcZipPath = path.join(OUT_DIR, srcZipName);
  createZipFromEntries(srcEntries, srcZipPath);
  console.log(`[release] Packed ${srcZipName} (${srcEntries.length} files, ${(fs.statSync(srcZipPath).size / 1048576).toFixed(2)} MB)`);

  const artifacts = [srcZipPath];

  // 2. If a built portable .exe matching this version is present in dist/, also pack OrbitalsGame-<ver>-windows.zip
  const builtExe = findBuiltPortableExe(ver);
  if (builtExe) {
    const winEntries = [
      { arcPath: 'OrbitalsGame/OrbitalsGame.exe', fullPath: builtExe }
    ];
    for (const doc of ['README.md', 'CHANGELOG.md', 'CHANGELOG.en.md', 'LICENSE', 'THIRD-PARTY-NOTICES.md']) {
      const full = path.join(ROOT, doc);
      if (fs.existsSync(full)) winEntries.push({ arcPath: `OrbitalsGame/${doc}`, fullPath: full });
    }
    const winZipName = `OrbitalsGame-${ver}-windows.zip`;
    const winZipPath = path.join(OUT_DIR, winZipName);
    createZipFromEntries(winEntries, winZipPath);
    console.log(`[release] Packed ${winZipName} (${(fs.statSync(winZipPath).size / 1048576).toFixed(2)} MB)`);
    artifacts.push(winZipPath);
  }

  // 2b. App em pasta (APP-INSTALADO-PLAN): OrbitalsGame-<ver>-windows-pasta.zip, o pacote que o app instalado aceita
  const pastaEntries = folderBuildEntries(ver);
  if (pastaEntries) {
    const pastaZipName = `OrbitalsGame-${ver}-windows-pasta.zip`;
    const pastaZipPath = path.join(OUT_DIR, pastaZipName);
    createZipFromEntries(pastaEntries, pastaZipPath);
    console.log(`[release] Packed ${pastaZipName} (${pastaEntries.length} files, ${(fs.statSync(pastaZipPath).size / 1048576).toFixed(2)} MB)`);
    artifacts.push(pastaZipPath);
  }

  // 3. Write SHA256SUMS.txt
  const sumLines = artifacts.map(p => `${sha256File(p)}  ${path.basename(p)}`);
  const sumsPath = path.join(OUT_DIR, 'SHA256SUMS.txt');
  fs.writeFileSync(sumsPath, sumLines.join('\n') + '\n', 'utf8');
  artifacts.push(sumsPath);

  // 4. Write RELEASE-NOTES.md (corpo da release, só pt) e RELEASE-NOTES.en.md (asset que o app baixa para o inglês).
  // O .en.md fica fora do SHA256SUMS.txt: o atualizador só confere os zips.
  let notesPath = '';
  for (const f of releaseNotesFiles(extractChangelogSection(ver), extractChangelogSectionEn(ver))) {
    const p = path.join(OUT_DIR, f.name);
    fs.writeFileSync(p, f.content, 'utf8');
    if (f.name === 'RELEASE-NOTES.md') notesPath = p;
    else artifacts.push(p);
  }

  console.log(`[release] SHA256SUMS.txt & RELEASE-NOTES.md ready in ${OUT_DIR}`);
  return { version: ver, artifacts, notesPath };
}

function findGhBin() {
  const candidates = [
    path.resolve(ROOT, '..', 'tools', 'gh', 'bin', 'gh.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'GitHub CLI', 'gh.exe'),
    'gh'
  ];
  for (const c of candidates) {
    try {
      execFileSync(c, ['--version'], { stdio: 'ignore' });
      return c;
    } catch {
      // continue
    }
  }
  throw new Error('GitHub CLI (gh) não encontrado. Instale o gh ou use a pasta tools\\gh.');
}

// Node para rodar as etapas do portão rápido (tests/fork e checar.mjs): o mesmo tools\node da pasta do projeto,
// senão o node do PATH (o .bat já o coloca na frente).
function nodeBin() {
  const localNodeDir = path.resolve(ROOT, '..', 'tools', 'node');
  const exe = process.platform === 'win32' ? 'node.exe' : 'node';
  const local = path.join(localNodeDir, exe);
  return fs.existsSync(local) ? local : 'node';
}

function ensureChangelogHasVersion(ver) {
  const clPath = path.join(ROOT, 'CHANGELOG.md');
  const today = new Date().toISOString().slice(0, 10);
  if (!fs.existsSync(clPath)) {
    fs.writeFileSync(clPath, `# Changelog — Meu Hub\n\n## [${ver}] - ${today}\n\n### Novidades\n- Nova versão v${ver} do Meu Hub.\n`, 'utf8');
    return;
  }
  const txt = fs.readFileSync(clPath, 'utf8');
  const re = new RegExp(`^##\\s+\\[?v?${ver.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\]?`, 'm');
  if (re.test(txt)) return;

  const autoNotes = extractChangelogSection(ver)
    .replace(/^##\s+Meu Hub v[^\n]+\n+/, '')
    .trim();
  const block = `## [${ver}] - ${today}\n\n${autoNotes}\n\n`;
  const idx = txt.indexOf('\n## ');
  const updated = idx >= 0
    ? txt.slice(0, idx + 1) + block + txt.slice(idx + 1)
    : txt.trimEnd() + '\n\n' + block;
  fs.writeFileSync(clPath, updated, 'utf8');
}

function isPidAlive(pid) {
  const n = Number(pid);
  if (!Number.isInteger(n) || n <= 0) return false;
  try {
    process.kill(n, 0);
    return true;
  } catch (e) {
    return !!(e && e.code === 'EPERM');
  }
}

function detectActiveGameSession({ dataDir = path.join(ROOT, 'data'), checkProcesses = true } = {}) {
  const sessionPath = path.join(dataDir, 'active-session.json');
  if (fs.existsSync(sessionPath)) {
    try {
      const sess = JSON.parse(fs.readFileSync(sessionPath, 'utf8'));
      if (sess && sess.hubPid && isPidAlive(sess.hubPid)) {
        return {
          active: true,
          source: 'active-session.json',
          title: sess.title || sess.id || 'Jogo em andamento',
          systemId: sess.systemId || '',
          hubPid: sess.hubPid
        };
      }
    } catch {
      // ignore malformed stale file
    }
  }

  if (checkProcesses && process.platform === 'win32') {
    try {
      const psScript = `
        $root = [System.IO.Path]::GetFullPath($env:MEUHUB_ROOT).ToLowerInvariant()
        $emuNames = @('pcsx2','pcsx2-qt','dolphin','duckstation','duckstation-qt-x64-releaseltcg','eden','rpcs3','retroarch','xenia','xenia_canary','ppssppwindows64','ppssppwindows','shadps4','cemu','citra-qt','azahar','mgba','ryujinx','sudachi','yuzu')
        $procs = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue
        $hubPids = @()
        foreach ($p in $procs) {
          $exe = [string]$p.ExecutablePath
          $cmd = [string]$p.CommandLine
          if (($p.Name -match '^(electron|OrbitalsGame|Orbitals Game|MeuHub|Boxshelf)\\.exe$') -and ($exe.ToLowerInvariant().StartsWith($root) -or $cmd.ToLowerInvariant().Contains($root))) {
            $hubPids += [int]$p.ProcessId
          }
        }
        foreach ($p in $procs) {
          $base = ([string]$p.Name -replace '\\.exe$','').ToLowerInvariant()
          if ($emuNames -contains $base) {
            Write-Output ("EMU:" + $p.Name + ":" + $p.ProcessId)
            exit 0
          }
          if (($hubPids -contains [int]$p.ParentProcessId) -and ($p.Name -notmatch '^(electron|OrbitalsGame|Orbitals Game|MeuHub|Boxshelf|cmd|conhost|powershell|pwsh)\\.exe$')) {
            Write-Output ("CHILD:" + $p.Name + ":" + $p.ProcessId)
            exit 0
          }
        }
      `;
      const out = execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psScript], {
        env: { ...process.env, MEUHUB_ROOT: ROOT },
        encoding: 'utf8',
        timeout: 6000
      }).trim();
      if (out.startsWith('EMU:') || out.startsWith('CHILD:')) {
        const parts = out.split(':');
        return {
          active: true,
          source: parts[0] === 'EMU' ? 'emulator-process' : 'hub-child-process',
          title: parts[1] || 'Processo de jogo',
          pid: Number(parts[2]) || 0
        };
      }
    } catch {
      // non-fatal process inspection
    }
  }

  return { active: false };
}

function safeRelaunchApp({ dataDir = path.join(ROOT, 'data') } = {}) {
  if (process.platform !== 'win32' || process.env.CI) {
    return { relaunched: false, reason: 'non-interactive-env' };
  }

  const active = detectActiveGameSession({ dataDir, checkProcesses: true });
  if (active.active) {
    console.log(`[release] Jogo ativo detectado (${active.title} via ${active.source}) — Meu Hub NÃO será fechado para preservar o tracking da jogatina.`);
    return { relaunched: false, skippedForActiveGame: true, active };
  }

  // Close any running Meu Hub instance belonging to ROOT gracefully first, then clean up helpers
  try {
    const closeScript = `
      $root = [System.IO.Path]::GetFullPath($env:MEUHUB_ROOT).ToLowerInvariant()
      $self = [int]$env:MEUHUB_SELF
      $targets = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
        # never this script itself: run with the repo's own Electron as Node, it matched and killed itself (28/11/2026)
        ($_.ProcessId -ne $self) -and (-not ([string]$_.CommandLine).ToLowerInvariant().Contains('fork-release.js')) -and
        ($_.Name -match '^(electron|OrbitalsGame|Orbitals Game|MeuHub|Boxshelf)\\.exe$') -and (
          ([string]$_.ExecutablePath).ToLowerInvariant().StartsWith($root) -or
          ([string]$_.CommandLine).ToLowerInvariant().Contains($root)
        )
      }
      if ($targets) {
        foreach ($t in $targets) {
          try {
            $gp = Get-Process -Id $t.ProcessId -ErrorAction SilentlyContinue
            if ($gp -and $gp.MainWindowHandle -ne 0) { [void]$gp.CloseMainWindow() }
          } catch {}
        }
        $deadline = (Get-Date).AddMilliseconds(3500)
        while ((Get-Date) -lt $deadline) {
          $alive = @($targets | Where-Object { Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue })
          if ($alive.Count -eq 0) { break }
          Start-Sleep -Milliseconds 200
        }
        foreach ($t in $targets) {
          Stop-Process -Id $t.ProcessId -Force -ErrorAction SilentlyContinue
        }
        # the new instance quits at once ("Already running") while the old one still holds the single-instance lock
        $deadline = (Get-Date).AddSeconds(15)
        while ((Get-Date) -lt $deadline) {
          $alive = @($targets | Where-Object { Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue })
          if ($alive.Count -eq 0) { break }
          Start-Sleep -Milliseconds 250
        }
        Write-Output ("CLOSED:" + @($targets).Count)
      } else {
        Write-Output "CLOSED:0"
      }
    `;
    const closedOut = execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', closeScript], {
      env: { ...process.env, MEUHUB_ROOT: ROOT, MEUHUB_SELF: String(process.pid) },
      encoding: 'utf8',
      timeout: 25000
    }).trim();
    console.log(`[release] Instâncias anteriores verificadas (${closedOut}).`);
  } catch (e) {
    console.warn(`[release] Aviso ao encerrar instância anterior: ${e.message}`);
  }

  const electronExe = path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
  const builtExe = findBuiltPortableExe();
  const launchBin = fs.existsSync(electronExe) ? electronExe : builtExe;
  const launchArgs = launchBin === electronExe ? ['.'] : [];

  if (!launchBin || !fs.existsSync(launchBin)) {
    console.warn('[release] Executável do Meu Hub não encontrado para reabertura automática.');
    return { relaunched: false, reason: 'binary-not-found' };
  }

  const env = { ...process.env, MEUHUB_BIN: launchBin, MEUHUB_ROOT: ROOT, MEUHUB_IS_ELEC: launchBin === electronExe ? '1' : '0' };
  delete env.ELECTRON_RUN_AS_NODE;
  const startScript = `
    Remove-Item Env:\\ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
    $cmdLine = if ($env:MEUHUB_IS_ELEC -eq '1') { '"' + $env:MEUHUB_BIN + '" .' } else { '"' + $env:MEUHUB_BIN + '"' }
    $cim = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{
      CommandLine = $cmdLine
      CurrentDirectory = $env:MEUHUB_ROOT
    } -ErrorAction SilentlyContinue
    if ($cim -and $cim.ReturnValue -eq 0 -and $cim.ProcessId) {
      Write-Output $cim.ProcessId
    } else {
      if ($env:MEUHUB_IS_ELEC -eq '1') {
        $p = Start-Process -FilePath $env:MEUHUB_BIN -ArgumentList '.' -WorkingDirectory $env:MEUHUB_ROOT -PassThru
      } else {
        $p = Start-Process -FilePath $env:MEUHUB_BIN -WorkingDirectory $env:MEUHUB_ROOT -PassThru
      }
      Write-Output $p.Id
    }
  `;
  const launchedPid = Number(execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', startScript], {
    env,
    encoding: 'utf8',
    timeout: 8000
  }).trim()) || 0;
  // confirm it stayed open: a launch that hits a lingering instance exits within a second or two
  if (launchedPid > 0) {
    try { execFileSync('powershell.exe', ['-NoProfile', '-Command', 'Start-Sleep -Seconds 4'], { timeout: 10000 }); }
    catch (e) { console.warn(`[release] Aviso ao aguardar a reabertura: ${e.message}`); }
  }
  if (!isPidAlive(launchedPid)) {
    console.warn(`[release] O Meu Hub abriu (PID ${launchedPid}) mas fechou em seguida. Abra pelo atalho de sempre.`);
    return { relaunched: false, reason: 'exited-right-away', pid: launchedPid };
  }
  console.log(`[release] Meu Hub reaberto automaticamente (PID ${launchedPid}) na nova versão!`);
  return { relaunched: true, pid: launchedPid };
}

// O SHA256SUMS.txt da release tem de bater com os zips que subiram: o atualizador recusa o pacote se não bater.
function verifyReleaseSums(gh, tag, artifacts) {
  const local = fs.readFileSync(artifacts.find(p => /SHA256SUMS\.txt$/i.test(p)), 'utf8').trim();
  const remote = execFileSync(gh, ['release', 'download', tag, '--repo', REPO, '-p', 'SHA256SUMS.txt', '-O', '-'], { cwd: ROOT, encoding: 'utf8' }).trim();
  if (local.replace(/\r/g, '') !== remote.replace(/\r/g, '')) {
    console.error('[release] ERRO: o SHA256SUMS.txt da release não é o deste build. Reenviando o certo.');
    execFileSync(gh, ['release', 'upload', tag, artifacts.find(p => /SHA256SUMS\.txt$/i.test(p)), '--clobber', '--repo', REPO], { cwd: ROOT, stdio: 'inherit' });
  } else {
    console.log('[release] SHA256SUMS.txt da release confere com os zips.');
  }
}

// Canal do site (orbitals.maykcoisa.com.br/download/latest.json): é por ele que aparelhos sem login no GitHub
// (o ROG Ally) acham a versão nova, porque o repositório é privado. Sem este passo o canal parou na 1.22.0.
// O site mora no repositório mayccoisa/orbitals-hub; publica a partir do main dele, num checkout só para isso.
function deploySiteChannel(ver) {
  const dir = process.env.ORBITALS_SITE_DIR || path.resolve(ROOT, '..', '_orbitals-deploy-main');
  const fail = msg => { console.error(`[release] ATENÇÃO: canal do site NÃO atualizado (${msg}). Rode "npm run deploy:site" em ${dir}.`); process.exitCode = 1; };
  if (!fs.existsSync(path.join(dir, 'package.json'))) return fail('checkout do site não encontrado');
  const git = a => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8' }).trim();
  try {
    if (git(['status', '--porcelain', '--untracked-files=no'])) return fail('o checkout do site tem mudanças locais');
    git(['fetch', '-q', 'origin']);
    git(['checkout', '-q', '--detach', 'origin/main']);
    console.log(`[release] Publicando o canal do site (${git(['log', '--oneline', '-1'])})...`);
    execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'deploy:site'], { cwd: dir, stdio: 'inherit', shell: process.platform === 'win32' });
    const m = JSON.parse(fs.readFileSync(path.join(dir, 'dist', 'download', 'latest.json'), 'utf8'));
    if (String(m.versao) !== ver) return fail(`latest.json ficou em ${m.versao}`);
    console.log(`[release] Canal do site na v${ver}.`);
  } catch (e) {
    fail(e.message.split('\n')[0]);
  }
}
function publishRelease({ targetVersion = '', buildExe = false, relaunch = true, site = true } = {}) {
  const pkgPath = path.join(ROOT, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const ver = (targetVersion || pkg.version || '').replace(/^v/i, '').trim();
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(ver)) {
    throw new Error(`Versão inválida: "${ver}". Use o formato X.Y.Z (ex.: 1.1.0).`);
  }
  allyGate();

  if (pkg.version !== ver) {
    pkg.version = ver;
    fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
    console.log(`[release] Bumped package.json version -> ${ver}`);
  }
  ensureChangelogHasVersion(ver);

  // Commit version/changelog if dirty, tag v<ver>, and push to origin
  const statusOut = execFileSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' }).trim();
  if (statusOut) {
    execFileSync('git', ['add', '-A'], { cwd: ROOT, stdio: 'inherit' });
    execFileSync('git', ['commit', '-m', `chore(release): Orbitals Game v${ver}`], { cwd: ROOT, stdio: 'inherit' });
  }

  const tag = `v${ver}`;
  const existingTags = execFileSync('git', ['tag', '-l', tag], { cwd: ROOT, encoding: 'utf8' }).trim();
  if (!existingTags) {
    execFileSync('git', ['tag', '-a', tag, '-m', `Orbitals Game ${tag}`], { cwd: ROOT, stdio: 'inherit' });
  }
  const curBranch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  if (curBranch !== 'main') {
    execFileSync('git', ['branch', '-f', 'main', 'HEAD'], { cwd: ROOT, stdio: 'inherit' });
  }
  const pushRefs = curBranch && curBranch !== 'HEAD' && curBranch !== 'main'
    ? [curBranch, 'main', tag]
    : ['main', tag];
  execFileSync('git', ['push', 'origin', ...pushRefs], { cwd: ROOT, stdio: 'inherit' });

  const packed = packRelease({ buildExe });
  const gh = findGhBin();

  // Check if release already exists on mayccoisa/orbitals -> upload --clobber, else create
  let exists = false;
  try {
    execFileSync(gh, ['release', 'view', tag, '--repo', REPO], { cwd: ROOT, stdio: 'ignore' });
    exists = true;
  } catch {
    exists = false;
  }

  if (exists) {
    execFileSync(gh, ['release', 'upload', tag, ...packed.artifacts, '--clobber', '--repo', REPO], { cwd: ROOT, stdio: 'inherit' });
    execFileSync(gh, ['release', 'edit', tag, '--title', `Orbitals Game v${ver}`, '--notes-file', packed.notesPath, '--repo', REPO], { cwd: ROOT, stdio: 'inherit' });
  } else {
    execFileSync(gh, [
      'release', 'create', tag,
      ...packed.artifacts,
      '--repo', REPO,
      '--title', `Orbitals Game v${ver}`,
      '--notes-file', packed.notesPath
    ], { cwd: ROOT, stdio: 'inherit' });
  }

  console.log(`\n[release] Publicada com sucesso: https://github.com/${REPO}/releases/tag/${tag}`);
  verifyReleaseSums(gh, tag, packed.artifacts);
  if (site) deploySiteChannel(ver);
  if (relaunch) {
    safeRelaunchApp();
  }
}

// ---------- Canal Nightling (docs/NIGHTLING-PLAN.md) ----------

// Próxima versão Nightling a partir das tags existentes. Pura: recebe a lista de tags, não fala com git.
// base = próxima estável (minor da última estável vX.Y.Z mais um, patch 0); N = maior sufixo vBASE-nightling.N + 1.
function nextNightlingVersion(tags) {
  const list = (Array.isArray(tags) ? tags : []).map(t => String(t || '').trim()).filter(Boolean);
  const stableRe = /^v?(\d+)\.(\d+)\.(\d+)$/;
  let maj = 0, min = 0, patch = 0, achou = false;
  for (const t of list) {
    const m = stableRe.exec(t);
    if (!m) continue;
    const a = Number(m[1]), b = Number(m[2]), c = Number(m[3]);
    if (!achou || a > maj || (a === maj && (b > min || (b === min && c > patch)))) {
      maj = a; min = b; patch = c; achou = true;
    }
  }
  if (!achou) {
    throw new Error('Nenhuma tag estável vX.Y.Z encontrada para calcular a próxima versão Nightling.');
  }
  const base = `${maj}.${min + 1}.0`;
  const nightlingRe = new RegExp(`^v?${base.replace(/\./g, '\\.')}-nightling\\.(\\d+)$`);
  let n = 0;
  for (const t of list) {
    const m = nightlingRe.exec(t);
    if (m) n = Math.max(n, Number(m[1]));
  }
  const next = n + 1;
  const version = `${base}-nightling.${next}`;
  return { base, n: next, version, tag: `v${version}` };
}

// Só a branch nightling gera Nightling: o publish atual move a main, e isso NUNCA pode acontecer aqui.
function assertNightlingBranch(branch) {
  const b = String(branch || '').trim();
  if (b !== 'nightling') {
    throw new Error(`O comando nightling só roda na branch "nightling" (atual: "${b || 'detached HEAD'}"). Troque de branch antes de gerar a Nightling.`);
  }
  return b;
}

// M1, M2, volume e ícones no ROG Ally (dono, 22/12/2026): barra a estável e a Nightling, sem opção de pular
function allyGate() {
  try {
    execFileSync(nodeBin(), ['scripts/portao-ally.mjs'], { cwd: ROOT, stdio: 'inherit' });
  } catch (e) {
    throw new Error('Portão do ROG Ally falhou (M1, M2, volume ou ícones). Nada foi gravado; corrija e rode de novo.');
  }
}

function quickNightlingGate() {
  allyGate();
  console.log('[nightling] Portão rápido da Nightling (aborta no primeiro que falhar):');
  const etapas = [
    ['checagem rápida (sintaxe + régua estática + testes)', ['scripts/checar.mjs']],
  ];
  for (const [nome, argv] of etapas) {
    console.log(`[nightling] ${nome}: node ${argv.join(' ')}`);
    try {
      execFileSync(nodeBin(), argv, { cwd: ROOT, stdio: 'inherit' });
    } catch (e) {
      throw new Error(`[nightling] Portão rápido falhou em "${nome}". Nada foi gravado; corrija e rode de novo.`);
    }
  }
}

// Gera uma versão Nightling: só na branch nightling, portão rápido, tag e pré-lançamento. NUNCA move a main
// nem publica o site (o canal do site é outro passo, com aval do dono).
function nightlingRelease({ dryRun = false, buildExe = false } = {}) {
  const branch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  assertNightlingBranch(branch);

  try { execFileSync('git', ['fetch', '--tags', 'origin'], { cwd: ROOT, stdio: 'inherit' }); } catch (e) { console.warn('[nightling] git fetch --tags falhou:', e.message); }
  const tags = execFileSync('git', ['tag'], { cwd: ROOT, encoding: 'utf8' })
    .split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const { base, n, version, tag } = nextNightlingVersion(tags);

  if (dryRun) {
    console.log('[nightling] DRY-RUN: nada é gravado, nenhum comando de git/gh roda.\n');
    console.log(`  branch atual : ${branch}`);
    console.log(`  base (próxima estável): ${base}`);
    console.log(`  N            : ${n}`);
    console.log(`  versão       : ${version}`);
    console.log(`  tag          : ${tag}`);
    console.log('\n  Etapas (só com a geração real):');
    console.log('  1. node --test tests/fork');
    console.log('  2. node scripts/checar.mjs (sintaxe + testes, sem régua), depois do portão do ROG Ally (scripts/portao-ally.mjs)');
    console.log(`  3. package.json -> ${version} e entrada no CHANGELOG`);
    console.log(`  4. commit chore(nightling): Orbitals Game v${version} e tag anotada ${tag}`);
    console.log(`  5. git push origin nightling ${tag}`);
    console.log('  6. packRelease (zips + SHA256SUMS.txt)');
    console.log(`  7. gh release create ${tag} --prerelease --title "Orbitals Game v${version} (Nightling)"`);
    console.log('  8. verifyReleaseSums');
    return { dryRun: true, branch, base, n, version, tag };
  }

  quickNightlingGate();

  const pkgPath = path.join(ROOT, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  if (pkg.version !== version) {
    pkg.version = version;
    fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
    console.log(`[nightling] package.json -> ${version}`);
  }
  ensureChangelogHasVersion(version);

  const statusOut = execFileSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' }).trim();
  if (statusOut) {
    execFileSync('git', ['add', '--', 'package.json', 'CHANGELOG.md'], { cwd: ROOT, stdio: 'inherit' });
    execFileSync('git', ['commit', '-m', `chore(nightling): Orbitals Game v${version}`], { cwd: ROOT, stdio: 'inherit' });
  }
  const existingTags = execFileSync('git', ['tag', '-l', tag], { cwd: ROOT, encoding: 'utf8' }).trim();
  if (!existingTags) {
    execFileSync('git', ['tag', '-a', tag, '-m', `Orbitals Game ${version} (Nightling)`], { cwd: ROOT, stdio: 'inherit' });
  }
  // Só a branch nightling e a tag: nunca git branch -f main nem push da main.
  execFileSync('git', ['push', 'origin', 'nightling', tag], { cwd: ROOT, stdio: 'inherit' });

  const packed = packRelease({ buildExe });
  const gh = findGhBin();
  execFileSync(gh, [
    'release', 'create', tag,
    ...packed.artifacts,
    '--repo', REPO,
    '--prerelease',
    '--title', `Orbitals Game v${version} (Nightling)`,
    '--notes-file', packed.notesPath
  ], { cwd: ROOT, stdio: 'inherit' });

  verifyReleaseSums(gh, tag, packed.artifacts);

  console.log(`\n[nightling] Pré-lançamento Nightling publicado: https://github.com/${REPO}/releases/tag/${tag}`);
  console.log('[nightling] Lembrete: pré-lançamento Nightling; o site só recebe depois do aval do dono.');
  return { dryRun: false, branch, base, n, version, tag };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const cmd = args[0] || 'pack';
  const buildExe = args.includes('--exe');
  const noRelaunch = args.includes('--no-relaunch');
  const posArgs = args.slice(1).filter(a => !a.startsWith('--'));

  if (cmd === 'notes') {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    process.stdout.write(extractChangelogSection(posArgs[0] || pkg.version));
  } else if (cmd === 'pack') {
    packRelease({ buildExe });
  } else if (cmd === 'publish') {
    publishRelease({ targetVersion: posArgs[0] || '', buildExe, relaunch: !noRelaunch, site: !args.includes('--sem-site') });
  } else if (cmd === 'relaunch') {
    safeRelaunchApp();
  } else if (cmd === 'nightling') {
    nightlingRelease({ dryRun: args.includes('--dry-run'), buildExe });
  } else {
    console.error(`Unknown command: ${cmd}. Expected: notes | pack | publish | relaunch | nightling`);
    process.exit(1);
  }
}

module.exports = { createZipFromEntries, extractChangelogSection, releaseNotesFiles, packRelease, detectActiveGameSession, safeRelaunchApp, folderBuildEntries, nextNightlingVersion, assertNightlingBranch, publishRelease, nightlingRelease };
