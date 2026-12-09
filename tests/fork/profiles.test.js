'use strict';
// [FORK] profiles.js (docs/MULTI-CONTA-PLAN.md slice 1): accounts, the active one, the timeline and the D4 migration.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createProfiles, normalize } = require('../../main/fork/profiles');

function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-profiles-'));
  return { dir, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}
const clock = (start = 1_000_000) => { let t = start; const f = () => t; f.set = v => { t = v; }; return f; };

test('profiles: the first start makes account 1 from today\'s name and avatar (D4)', async () => {
  const s = sandbox();
  try {
    const now = clock();
    const p = createProfiles({ dataDir: s.dir, now, initial: () => ({ name: '  Maycon  ', avatar: 'fork/avatars/avatar-07.png' }) });
    const l = await p.list();
    assert.deepEqual(l, { active: 'p1', autoLogin: '', accounts: [{ id: 'p1', name: 'Maycon', avatar: 'fork/avatars/avatar-07.png', createdAt: 1_000_000 }] });
    await p.flush();
    const disk = JSON.parse(fs.readFileSync(p.file, 'utf8'));
    assert.deepEqual(disk.timeline, [{ id: 'p1', from: 1_000_000 }]);
    // no name and an unknown avatar: safe defaults
    const s2 = sandbox();
    try {
      const q = createProfiles({ dataDir: s2.dir, initial: () => ({ name: '', avatar: 'C:\\x.png' }) });
      const a = await q.active();
      assert.deepEqual([a.name, a.avatar], ['Jogador 1', 'fork/avatars/avatar-01.png']);
    } finally { s2.cleanup(); }
  } finally { s.cleanup(); }
});

test('profiles: add gives "Jogador 2" and another avatar; duplicate names and a ninth account are refused', async () => {
  const s = sandbox();
  try {
    const p = createProfiles({ dataDir: s.dir, initial: () => ({ name: 'Maycon', avatar: 'fork/avatars/avatar-02.png' }) });
    const b = await p.add();
    assert.equal(b.id, 'p2');
    assert.equal(b.name, 'Jogador 2');
    assert.notEqual(b.avatar, 'fork/avatars/avatar-02.png');
    await assert.rejects(p.add({ name: 'maycon' }), /Já existe/);
    await assert.rejects(p.update('p2', { name: '   ' }), /vazio/);
    const r = await p.update('p2', { name: 'Esposa', avatar: 'fork/avatars/avatar-09.png' });
    assert.deepEqual([r.name, r.avatar], ['Esposa', 'fork/avatars/avatar-09.png']);
    for (let i = 0; i < 6; i++) await p.add();
    await assert.rejects(p.add(), /No máximo 8/);
    await assert.rejects(p.update('p99', { name: 'x' }), /não encontrada/);
  } finally { s.cleanup(); }
});

test('profiles: switching writes the timeline, survives a restart, and whoAt answers by time', async () => {
  const s = sandbox();
  try {
    const now = clock(1000);
    const events = [];
    const p = createProfiles({ dataDir: s.dir, now, initial: () => ({ name: 'Maycon' }), onChanged: v => events.push(v.active) });
    await p.add({ name: 'Esposa' });
    now.set(5000);
    await p.switchTo('p2');
    now.set(5000);
    await p.switchTo('p2'); // same account: nothing changes
    now.set(9000);
    await p.switchTo('p1');
    await assert.rejects(p.switchTo('p7'), /não encontrada/);
    assert.deepEqual(events, ['p1', 'p2', 'p1']); // add, then the two real switches
    assert.deepEqual([p.whoAt(500), p.whoAt(4999), p.whoAt(5000), p.whoAt(8999), p.whoAt(9000), p.whoAt(99999)], ['p1', 'p1', 'p2', 'p2', 'p1', 'p1']);
    await p.flush();
    const again = createProfiles({ dataDir: s.dir, initial: () => { throw new Error('não deveria migrar de novo'); } });
    const l = await again.list();
    assert.equal(l.active, 'p1');
    assert.equal(l.accounts.length, 2);
    assert.equal(again.whoAt(6000), 'p2');
    const disk = JSON.parse(fs.readFileSync(p.file, 'utf8'));
    assert.deepEqual(disk.timeline, [{ id: 'p1', from: 1000, to: 5000 }, { id: 'p2', from: 5000, to: 9000 }, { id: 'p1', from: 9000 }]);
  } finally { s.cleanup(); }
});

test('profiles: a broken profiles.json is kept aside, never overwritten, and a fresh one starts', async () => {
  const s = sandbox();
  try {
    const f = path.join(s.dir, 'profiles.json');
    fs.writeFileSync(f, '{"accounts": [ {"id": "p1", "na');
    const logs = [];
    const p = createProfiles({ dataDir: s.dir, now: () => 42, log: (...a) => logs.push(a.join(' ')), initial: () => ({ name: 'Maycon' }) });
    assert.equal((await p.active()).name, 'Maycon');
    assert.equal(fs.readFileSync(path.join(s.dir, 'profiles.json.ilegivel-42'), 'utf8'), '{"accounts": [ {"id": "p1", "na');
    assert.ok(logs.some(l => /ilegível/.test(l)));
  } finally { s.cleanup(); }
});

test('profiles: normalize drops bad accounts and timeline entries', () => {
  assert.equal(normalize(null), null);
  assert.equal(normalize({ accounts: [] }), null);
  const n = normalize({ active: 'p9', accounts: [{ id: 'p1', name: 'A' }, { id: 'p1', name: 'dup' }, { id: '../x', name: 'B' }, { id: 'p2', name: '' }, { id: 'p3', name: 'C', avatar: 'javascript:alert(1)' }],
    timeline: [{ id: 'p1', from: 10 }, { id: 'zz', from: 20 }, { id: 'p3', from: 'x' }] });
  assert.deepEqual(n.accounts.map(a => a.id), ['p1', 'p3']);
  assert.equal(n.accounts[1].avatar, 'fork/avatars/avatar-01.png');
  assert.equal(n.active, 'p1');
  assert.deepEqual(n.timeline, [{ id: 'p1', from: 10 }]);
});

test('profiles: each account keeps its own favorites and hidden games (slice 2)', async () => {
  const s = sandbox();
  try {
    const p = createProfiles({ dataDir: s.dir, initial: () => ({ name: 'Maycon' }) });
    await p.add({ name: 'Mari' });
    await p.update('p1', { favorites: ['steam-1', 'steam-1', 'local-2', 42], hidden: ['ps2-x'] });
    let l = await p.list();
    assert.deepEqual([l.accounts[0].favorites, l.accounts[0].hidden], [['steam-1', 'local-2'], ['ps2-x']]);
    assert.equal(l.accounts[1].favorites, undefined, 'never saved: the screen starts it empty');
    await p.update('p2', { name: 'Mariana', favorites: undefined });
    await p.flush();
    const again = createProfiles({ dataDir: s.dir });
    l = await again.list();
    assert.deepEqual(l.accounts.map(a => [a.name, a.favorites || null, a.hidden || null]), [['Maycon', ['steam-1', 'local-2'], ['ps2-x']], ['Mariana', null, null]]);
  } finally { s.cleanup(); }
});

test('profiles: autoLogin persists a direct-entry profile, resets to ask every time, and rejects unknown ids', async () => {
  const s = sandbox();
  try {
    const p = createProfiles({ dataDir: s.dir, initial: () => ({ name: 'Maycon' }) });
    await p.add({ name: 'Mari' });
    assert.equal(p.autoLoginId(), '');

    const r1 = await p.setAutoLogin('p2');
    assert.equal(r1.autoLogin, 'p2');
    assert.equal(p.autoLoginId(), 'p2');
    await assert.rejects(p.setAutoLogin('p99'), /não encontrada/);

    await p.flush();
    const again = createProfiles({ dataDir: s.dir });
    const l = await again.list();
    assert.equal(l.autoLogin, 'p2');
    assert.equal(again.autoLoginId(), 'p2');

    const r2 = await again.setAutoLogin('');
    assert.equal(r2.autoLogin, '');
    assert.equal(again.autoLoginId(), '');

    // normalize drops unknown autoLogin ids safely
    const norm = normalize({ active: 'p1', autoLogin: 'p99', accounts: [{ id: 'p1', name: 'A' }], timeline: [] });
    assert.equal(norm.autoLogin, '');
  } finally { s.cleanup(); }
});

test('accounts-ui: autoLogin enters directly without modal, mode switch keeps profile, manual picker still opens', async () => {
  const vm = require('vm');
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'fork', 'accounts', 'accounts-ui.js'), 'utf8');
  let opened = 0;
  let switchedTo = [];
  let state = {
    active: 'p1',
    autoLogin: 'p2',
    accounts: [
      { id: 'p1', name: 'Maycon', avatar: 'fork/avatars/avatar-01.png' },
      { id: 'p2', name: 'Mari', avatar: 'fork/avatars/avatar-02.png' }
    ]
  };
  const fakeWin = {
    FORK_ESC: s => String(s == null ? '' : s),
    FORK_MODAL: {
      top: () => null,
      open: () => {
        opened++;
        return {
          isConnected: true,
          _fkClose: () => {},
          querySelector: () => null,
          querySelectorAll: () => []
        };
      }
    },
    boxshelf: {
      getConfig: async () => ({ config: { ui: {} } }),
      saveConfig: async () => ({}),
      fork: {
        profilesList: async () => JSON.parse(JSON.stringify(state)),
        profilesUpdate: async () => ({}),
        profilesSwitch: async id => { state.active = id; switchedTo.push(id); return JSON.parse(JSON.stringify(state)); },
        bootProfileReady: async () => ({ ok: true })
      }
    },
    dispatchEvent: () => {},
    CustomEvent: function CustomEvent(n) { this.type = n; }
  };
  const ctx = vm.createContext({
    window: fakeWin,
    document: { getElementById: () => ({}), head: { appendChild: () => {} }, createElement: () => ({}) },
    console
  });
  vm.runInContext(src, ctx);

  // 1) Boot with autoLogin = 'p2' -> switches directly to p2 without opening modal
  const res1 = await fakeWin.FORK_ACCOUNTS.openPicker({ boot: true });
  assert.equal(res1, false);
  assert.equal(opened, 0);
  assert.deepEqual(switchedTo, ['p2']);
  assert.equal(fakeWin.FORK_ACCOUNT_CHOSEN, true);

  // 2) Boot again with autoLogin = '' after mode switch (FORK_ACCOUNT_CHOSEN = true) -> skips modal, keeps p2
  state.autoLogin = '';
  const res2 = await fakeWin.FORK_ACCOUNTS.openPicker({ boot: true });
  assert.equal(res2, false);
  assert.equal(opened, 0);
  assert.equal(state.active, 'p2');

  // 3) Manual picker open (no boot flag) -> opens modal even when autoLogin is configured
  state.autoLogin = 'p2';
  const res3 = await fakeWin.FORK_ACCOUNTS.openPicker({});
  assert.equal(res3, true);
  assert.equal(opened, 1);
});
