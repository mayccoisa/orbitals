'use strict';
// [FORK] Meu Hub Release Builder & Publisher (scripts/fork-release.js)
// Builds official Meu Hub release artifacts exclusively for mayccoisa/meu-hub:
//   - MeuHub-<version>-source.zip   (fast self-update bundle for folder / dev-full.bat installs)
//   - MeuHub-<version>-windows.zip  (standalone portable MeuHub.exe bundle when built with --exe)
//   - SHA256SUMS.txt                (cryptographic SHA-256 verification hashes)
//   - RELEASE-NOTES.md              (extracted from CHANGELOG.md for the GitHub Release & in-app modal)
//
// Usage:
//   node scripts/fork-release.js notes [version]
//   node scripts/fork-release.js pack [--exe]
//   node scripts/fork-release.js publish [newVersion] [--exe]

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'dist', 'release');
const REPO = 'mayccoisa/meu-hub';

const SOURCE_ALLOW_FILES = [
  'main.js',
  'preload.js',
  'preload-home.js',
  'preload-wum.js',
  'package.json',
  'package-lock.json',
  'README.md',
  'CHANGELOG.md',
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

function extractChangelogSection(version) {
  const ver = String(version || '').replace(/^v/i, '').trim();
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
      if (body) return `## Meu Hub v${ver}\n\n${body}\n`;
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
      return `## Meu Hub v${ver}\n\n### Novidades desta versão\n${logLines}\n`;
    }
  } catch {
    // git log optional
  }
  return `## Meu Hub v${ver}\n\n### Novidades desta versão\n- Melhorias gerais de desempenho, estabilidade e recursos do Meu Hub.\n`;
}

function findBuiltPortableExe() {
  const distDir = path.join(ROOT, 'dist');
  if (!fs.existsSync(distDir)) return '';
  const files = fs.readdirSync(distDir)
    .filter(f => /\.exe$/i.test(f) && !/unins/i.test(f))
    .map(f => ({ f, full: path.join(distDir, f), mtime: fs.statSync(path.join(distDir, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  return files[0] ? files[0].full : '';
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

  // 1. Always build MeuHub-<ver>-source.zip (used by folder / dev-full.bat installations)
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
  const srcZipName = `MeuHub-${ver}-source.zip`;
  const srcZipPath = path.join(OUT_DIR, srcZipName);
  createZipFromEntries(srcEntries, srcZipPath);
  console.log(`[release] Packed ${srcZipName} (${srcEntries.length} files, ${(fs.statSync(srcZipPath).size / 1048576).toFixed(2)} MB)`);

  const artifacts = [srcZipPath];

  // 2. If a built portable .exe is present in dist/, also pack MeuHub-<ver>-windows.zip
  const builtExe = findBuiltPortableExe();
  if (builtExe) {
    const winEntries = [
      { arcPath: 'MeuHub/MeuHub.exe', fullPath: builtExe }
    ];
    for (const doc of ['README.md', 'CHANGELOG.md', 'LICENSE', 'THIRD-PARTY-NOTICES.md']) {
      const full = path.join(ROOT, doc);
      if (fs.existsSync(full)) winEntries.push({ arcPath: `MeuHub/${doc}`, fullPath: full });
    }
    const winZipName = `MeuHub-${ver}-windows.zip`;
    const winZipPath = path.join(OUT_DIR, winZipName);
    createZipFromEntries(winEntries, winZipPath);
    console.log(`[release] Packed ${winZipName} (${(fs.statSync(winZipPath).size / 1048576).toFixed(2)} MB)`);
    artifacts.push(winZipPath);
  }

  // 3. Write SHA256SUMS.txt
  const sumLines = artifacts.map(p => `${sha256File(p)}  ${path.basename(p)}`);
  const sumsPath = path.join(OUT_DIR, 'SHA256SUMS.txt');
  fs.writeFileSync(sumsPath, sumLines.join('\n') + '\n', 'utf8');
  artifacts.push(sumsPath);

  // 4. Write RELEASE-NOTES.md
  const notes = extractChangelogSection(ver);
  const notesPath = path.join(OUT_DIR, 'RELEASE-NOTES.md');
  fs.writeFileSync(notesPath, notes, 'utf8');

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

function publishRelease({ targetVersion = '', buildExe = false } = {}) {
  const pkgPath = path.join(ROOT, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const ver = (targetVersion || pkg.version || '').replace(/^v/i, '').trim();
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(ver)) {
    throw new Error(`Versão inválida: "${ver}". Use o formato X.Y.Z (ex.: 1.1.0).`);
  }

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
    execFileSync('git', ['commit', '-m', `chore(release): Meu Hub v${ver}`], { cwd: ROOT, stdio: 'inherit' });
  }

  const tag = `v${ver}`;
  const existingTags = execFileSync('git', ['tag', '-l', tag], { cwd: ROOT, encoding: 'utf8' }).trim();
  if (!existingTags) {
    execFileSync('git', ['tag', '-a', tag, '-m', `Meu Hub ${tag}`], { cwd: ROOT, stdio: 'inherit' });
  }
  const curBranch = execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  execFileSync('git', ['branch', '-f', 'main', 'HEAD'], { cwd: ROOT, stdio: 'inherit' });
  const pushRefs = curBranch && curBranch !== 'HEAD' && curBranch !== 'main'
    ? [curBranch, 'main', tag]
    : ['main', tag];
  execFileSync('git', ['push', 'origin', ...pushRefs], { cwd: ROOT, stdio: 'inherit' });

  const packed = packRelease({ buildExe });
  const gh = findGhBin();

  // Check if release already exists on mayccoisa/meu-hub -> upload --clobber, else create
  let exists = false;
  try {
    execFileSync(gh, ['release', 'view', tag, '--repo', REPO], { cwd: ROOT, stdio: 'ignore' });
    exists = true;
  } catch {
    exists = false;
  }

  if (exists) {
    execFileSync(gh, ['release', 'upload', tag, ...packed.artifacts, '--clobber', '--repo', REPO], { cwd: ROOT, stdio: 'inherit' });
    execFileSync(gh, ['release', 'edit', tag, '--title', `Meu Hub v${ver}`, '--notes-file', packed.notesPath, '--repo', REPO], { cwd: ROOT, stdio: 'inherit' });
  } else {
    execFileSync(gh, [
      'release', 'create', tag,
      ...packed.artifacts,
      '--repo', REPO,
      '--title', `Meu Hub v${ver}`,
      '--notes-file', packed.notesPath
    ], { cwd: ROOT, stdio: 'inherit' });
  }

  console.log(`\n[release] Publicada com sucesso: https://github.com/${REPO}/releases/tag/${tag}`);
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const cmd = args[0] || 'pack';
  const buildExe = args.includes('--exe');
  const posArgs = args.slice(1).filter(a => !a.startsWith('--'));

  if (cmd === 'notes') {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    process.stdout.write(extractChangelogSection(posArgs[0] || pkg.version));
  } else if (cmd === 'pack') {
    packRelease({ buildExe });
  } else if (cmd === 'publish') {
    publishRelease({ targetVersion: posArgs[0] || '', buildExe });
  } else {
    console.error(`Unknown command: ${cmd}. Expected: notes | pack | publish`);
    process.exit(1);
  }
}

module.exports = { createZipFromEntries, extractChangelogSection, packRelease };
