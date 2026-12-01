'use strict';
// [FORK] emu-download.js (docs/ONBOARDING-PLAN.md slice 3): only the official source, the file checked, a new folder
// every time and the emulator's program found. No network: a fake fetch serves a release and a zip built here.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { createEmuDownload, SOURCES, allowed, pickRelease, newestStable, sourceById } = require('../../main/fork/emu-download');
const { CONSOLES } = require('../../main/systems');

const TAR = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
const onWindows = process.platform === 'win32' && fs.existsSync(TAR);

function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-emudl-'));
  return { dir, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}

// a zip with "Cemu_2.6/Cemu.exe" inside, made by Windows' own tar
function cemuZip(dir) {
  const src = path.join(dir, 'src', 'Cemu_2.6');
  fs.mkdirSync(src, { recursive: true });
  fs.writeFileSync(path.join(src, 'Cemu.exe'), 'MZ fake');
  fs.writeFileSync(path.join(src, 'readme.txt'), 'oi');
  const zip = path.join(dir, 'cemu.zip');
  execFileSync(TAR, ['-a', '-cf', zip, '-C', path.join(dir, 'src'), 'Cemu_2.6']);
  return fs.readFileSync(zip);
}

const response = (status, body, headers = {}) => {
  const h = new Map(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v)]));
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body || {}));
  return {
    status, ok: status >= 200 && status < 300, headers: { get: k => h.get(k.toLowerCase()) || null },
    json: async () => JSON.parse(buf.toString('utf8')), text: async () => buf.toString('utf8'),
    body: { getReader() { let sent = false; return { read: async () => (sent ? { done: true } : (sent = true, { done: false, value: new Uint8Array(buf) })) }; }, cancel: async () => {} }
  };
};

function fakeGitHub(zip, { digest, redirectTo } = {}) {
  const asked = [];
  const fetchFn = async url => {
    asked.push(url);
    if (url === 'https://api.github.com/repos/cemu-project/Cemu/releases/latest') {
      return response(200, { tag_name: 'v2.6', assets: [
        { name: 'cemu-2.6-ubuntu-22.04-x64.zip', size: 9, browser_download_url: 'https://github.com/cemu-project/Cemu/releases/download/v2.6/linux.zip' },
        { name: 'cemu-2.6-windows-x64.zip', size: zip.length, digest: digest || 'sha256:' + crypto.createHash('sha256').update(zip).digest('hex'),
          browser_download_url: 'https://github.com/cemu-project/Cemu/releases/download/v2.6/cemu-2.6-windows-x64.zip' }] });
    }
    if (url.startsWith('https://github.com/cemu-project/Cemu/releases/download/')) {
      return response(302, '', { location: redirectTo || 'https://release-assets.githubusercontent.com/x/cemu.zip?sig=1' });
    }
    if (url.startsWith('https://release-assets.githubusercontent.com/')) return response(200, zip, { 'content-length': zip.length });
    return response(404, 'no');
  };
  return { fetchFn, asked };
}

test('emu-download: every program it downloads is one the shelf already knows for that console', () => {
  for (const s of SOURCES) {
    if (s.systems === 'retro') continue;
    for (const id of s.systems) {
      const c = CONSOLES.find(x => x.id === id);
      assert.ok(c, `${s.id}: console ${id} exists`);
      const names = c.exeNames.map(n => String(n).toLowerCase());
      assert.ok(s.exe.every(e => names.includes(e.toLowerCase())), `${s.id}: ${s.exe} is in ${id}'s exeNames`);
    }
  }
  assert.ok(CONSOLES.some(c => c.raCore), 'there are RetroArch consoles for the RetroArch download');
});

test('emu-download: only https on the source\'s own hosts, and on github.com only its own repository', () => {
  const cemu = sourceById('cemu');
  assert.equal(allowed('https://api.github.com/repos/cemu-project/Cemu/releases/latest', cemu), true);
  assert.equal(allowed('https://github.com/cemu-project/Cemu/releases/download/v2.6/a.zip', cemu), true);
  assert.equal(allowed('https://github.com/evil/Cemu/releases/download/v2.6/a.zip', cemu), false);
  assert.equal(allowed('http://github.com/cemu-project/Cemu/releases/download/v2.6/a.zip', cemu), false);
  assert.equal(allowed('https://release-assets.githubusercontent.com:8443/a', cemu), false);
  assert.equal(allowed('https://user:pw@release-assets.githubusercontent.com/a', cemu), false);
  assert.equal(allowed('https://dl.dolphin-emu.org/releases/x.7z', cemu), false);
  assert.equal(allowed('https://dl.dolphin-emu.org/releases/x.7z', sourceById('dolphin')), true);
  assert.equal(allowed('not a url', cemu), false);
});

test('emu-download: picks the Windows file of each kind of source', () => {
  const ra = pickRelease(sourceById('retroarch'), '<a href="/stable/1.9.9/"></a><a href="/stable/1.22.2/"></a><a href="/stable/1.22.10/"></a>');
  assert.equal(ra.url, 'https://buildbot.libretro.com/stable/1.22.10/windows/x86_64/RetroArch.7z');
  assert.equal(newestStable('nada'), '');
  const dol = pickRelease(sourceById('dolphin'), { shortrev: '2609b', artifacts: [
    { system: 'Windows arm64', url: 'https://dl.dolphin-emu.org/releases/2609b/dolphin-2609b-arm64.7z' },
    { system: 'Windows x64', url: 'https://dl.dolphin-emu.org/releases/2609b/dolphin-2609b-x64.7z' }] });
  assert.equal(dol.file, 'dolphin-2609b-x64.7z');
  assert.throws(() => pickRelease(sourceById('dolphin'), { artifacts: [{ system: 'Windows x64', url: 'https://evil.example/dolphin-1-x64.7z' }] }), /Windows/);
  const xe = pickRelease(sourceById('xenia'), { tag_name: '02d2cb5', assets: [{ name: 'xenia_canary_windows_.zip', size: 5, browser_download_url: 'https://github.com/xenia-canary/xenia-canary-releases/releases/download/02d2cb5/xenia_canary_windows_.zip' }] });
  assert.equal(xe.sha256, '');
  assert.equal(xe.size, 5);
  assert.throws(() => pickRelease(sourceById('pcsx2'), { tag_name: 'v2', assets: [{ name: 'pcsx2-v2-windows-x64-installer.exe' }] }), /Windows/);
});

test('emu-download: downloads, checks the SHA-256, unpacks into a new folder and finds the program', { skip: !onWindows }, async () => {
  const s = sandbox();
  try {
    const zip = cemuZip(s.dir);
    const gh = fakeGitHub(zip);
    const events = [];
    const ed = createEmuDownload({ dataDir: path.join(s.dir, 'appdata'), docsDir: path.join(s.dir, 'Docs'), fetchFn: gh.fetchFn, emit: e => events.push(e.stage), platform: 'win32' });
    const r = await ed.get('cemu');
    const root = fs.realpathSync.native(ed.root); // (the results come with the real path: no 8.3 short names)
    assert.equal(r.exe, path.join(root, 'Cemu', 'Cemu.exe'));
    assert.deepEqual(r.systems, ['wiiu']);
    assert.ok(events.includes('resolve') && events.at(-1) === 'done');
    assert.equal(fs.existsSync(path.join(root, '.orbitals-download')), false, 'no leftovers');
    // a second download never overwrites the first
    const again = await ed.get('cemu');
    assert.equal(again.dir, path.join(root, 'Cemu (2)'));
    assert.equal(fs.readFileSync(path.join(root, 'Cemu', 'Cemu.exe'), 'utf8'), 'MZ fake');
  } finally { s.cleanup(); }
});

test('emu-download: a wrong SHA-256 or a redirect off the official hosts leaves nothing behind', { skip: !onWindows }, async () => {
  const s = sandbox();
  try {
    const zip = cemuZip(s.dir);
    const bad = createEmuDownload({ dataDir: path.join(s.dir, 'appdata'), docsDir: path.join(s.dir, 'Docs'), platform: 'win32',
      fetchFn: fakeGitHub(zip, { digest: 'sha256:' + '0'.repeat(64) }).fetchFn });
    await assert.rejects(bad.get('cemu'), /SHA-256/);
    assert.deepEqual(fs.readdirSync(bad.root), [], 'only the empty emulators folder is left');
    const off = fakeGitHub(zip, { redirectTo: 'https://evil.example/cemu.zip' });
    const ed = createEmuDownload({ dataDir: path.join(s.dir, 'appdata'), docsDir: path.join(s.dir, 'Docs'), platform: 'win32', fetchFn: off.fetchFn });
    await assert.rejects(ed.get('cemu'), /fonte oficial/);
    assert.ok(!off.asked.some(u => u.includes('evil.example')), 'the foreign host is never asked');
    await assert.rejects(ed.get('../x'), /desconhecido/);
    await assert.rejects(ed.get('kyty'), /desconhecido/);
  } finally { s.cleanup(); }
});

test('emu-download: GitHub\'s rate limit becomes a message with the wait', { skip: !onWindows }, async () => {
  const s = sandbox();
  try {
    const ed = createEmuDownload({ dataDir: path.join(s.dir, 'appdata'), docsDir: path.join(s.dir, 'Docs'), platform: 'win32', now: () => 1000e3,
      fetchFn: async () => response(403, 'limit', { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(1000 + 300) }) });
    await assert.rejects(ed.get('cemu'), /em 5 min/);
  } finally { s.cleanup(); }
});

test('emu-download: the folder is checked (no system folder, no whole Documents) and off Windows it says so', async () => {
  const s = sandbox();
  try {
    const sys = createEmuDownload({ dataDir: path.join(s.dir, 'appdata'), docsDir: s.dir, platform: 'win32',
      pickDir: async () => process.env.SystemRoot || 'C:\\Windows' });
    await assert.rejects(sys.chooseRoot(), /sistema/);
    // a folder that does not exist yet is judged by where it will be: inside the app's own data, refused
    const inData = createEmuDownload({ dataDir: s.dir, docsDir: path.join(s.dir, 'Docs'), platform: 'win32' });
    await assert.rejects(inData.get('cemu'), /Pasta do sistema\/do app/);
    assert.equal(fs.existsSync(path.join(s.dir, 'Docs')), false, 'nothing made');
    const canceled = createEmuDownload({ dataDir: path.join(s.dir, 'appdata'), docsDir: s.dir, pickDir: async () => '' });
    assert.equal((await canceled.chooseRoot()).canceled, true);
    const linux = createEmuDownload({ dataDir: s.dir, docsDir: s.dir, platform: 'linux' });
    assert.equal(linux.list().supported, false);
    await assert.rejects(linux.get('cemu'), /Windows/);
    const l = createEmuDownload({ dataDir: s.dir, docsDir: s.dir, retroSystems: ['snes', 'nes'] }).list();
    assert.deepEqual(l.items.find(i => i.id === 'retroarch').systems, ['snes', 'nes']);
    assert.deepEqual(l.items.find(i => i.id === 'dolphin').systems, ['gc', 'wii']);
  } finally { s.cleanup(); }
});
