'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const bgActivity = require(path.join(ROOT, 'renderer/fork/activity/bg-activity.js'));
const luckyTheme = require(path.join(ROOT, 'renderer/fork/lucky-theme/lucky-theme.js'));
const { createProfiles, cleanStyle } = require(path.join(ROOT, 'main/fork/profiles.js'));
const consoleProfile = require(path.join(ROOT, 'renderer/fork/theme/console-profile.js'));

test('bg-activity: agrega tarefas simultâneas em segundo plano e limpa ao finalizar', () => {
  bgActivity.stop();
  const h = bgActivity._handlers;

  h.onAutoArt({ running: true, done: 2, total: 10, found: 1 });
  h.onHub({ syncing: true });
  h.onSaveVault({ running: true, title: 'Chrono Trigger' });

  const active = bgActivity.listTasks();
  assert.equal(active.length, 3);
  assert.ok(active.some(x => x.key === 'autoArt' && x.label.includes('2/10')));
  assert.ok(active.some(x => x.key === 'hubSync'));
  assert.ok(active.some(x => x.key === 'saveVault' && x.label.includes('Chrono Trigger')));

  h.onAutoArt({ running: false, done: 10, total: 10, found: 4 });
  h.onHub({ syncing: false });
  h.onSaveVault({ running: false, title: 'Chrono Trigger', ok: true, backedUp: true });
  assert.equal(bgActivity.listTasks().length, 0);
});

test('lucky-theme: sorteio raro ativa Aureum Rift ou Matrix Terminal apenas na sessão', () => {
  luckyTheme._resetForTests();

  // Sem sorte (>= chance)
  const miss = luckyTheme.roll({ chance: 0.08, random: () => 0.5, ignoreConfig: true, banner: false, sound: false });
  assert.equal(miss.active, false);

  // Com sorte (< chance) e peso Aureum (< 0.7)
  let seq = [0.02, 0.2];
  const hitAureum = luckyTheme.roll({ forceRoll: true, chance: 0.08, random: () => seq.shift(), ignoreConfig: true, banner: false, sound: false });
  assert.equal(hitAureum.active, true);
  assert.equal(hitAureum.variant, 'aureum');
  assert.equal(hitAureum.name, 'Aureum Rift');

  // Com sorte (< chance) e peso Matrix (>= 0.7)
  let seq2 = [0.01, 0.85];
  const hitMatrix = luckyTheme.roll({ forceRoll: true, chance: 0.08, random: () => seq2.shift(), ignoreConfig: true, banner: false, sound: false });
  assert.equal(hitMatrix.active, true);
  assert.equal(hitMatrix.variant, 'matrix');
  assert.equal(hitMatrix.name, 'Matrix Terminal');

  // Desativar volta ao padrão
  const off = luckyTheme.deactivate();
  assert.equal(off.active, false);
  assert.equal(off.variant, null);
});

test('profiles: persiste profileStyle (classic, showcase, collector) por conta e rejeita inválidos', async () => {
  assert.equal(cleanStyle('showcase'), 'showcase');
  assert.equal(cleanStyle('collector'), 'collector');
  assert.equal(cleanStyle('invalido'), undefined);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitals-prof-style-'));
  try {
    const p = createProfiles({ dataDir: dir });
    const l0 = await p.list();
    assert.equal(l0.active, 'p1');

    const upd = await p.update('p1', { profileStyle: 'showcase' });
    assert.equal(upd.profileStyle, 'showcase');

    // Recarrega do disco
    const p2 = createProfiles({ dataDir: dir });
    const a2 = await p2.active();
    assert.equal(a2.profileStyle, 'showcase');

    assert.equal(consoleProfile.resolveProfileStyle({ ui: { profileStyle: 'collector' } }, { active: 'p1', accounts: [a2] }), 'showcase');
    assert.equal(consoleProfile.resolveProfileStyle({ ui: { profileStyle: 'collector' } }, null), 'collector');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('orçamento: novos arquivos sob demanda ficam abaixo de 60 KB e não entram no index.html', () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, 'renderer/index.html'), 'utf8');
  assert.ok(!indexHtml.includes('bg-activity'), 'bg-activity não entra no index.html (0 KB no startup)');
  assert.ok(!indexHtml.includes('lucky-theme'), 'lucky-theme não entra no index.html (0 KB no startup)');
  assert.ok(!indexHtml.includes('ui-polish'), 'ui-polish não entra no index.html (0 KB no startup)');

  for (const rel of [
    'renderer/fork/activity/bg-activity.js',
    'renderer/fork/activity/bg-activity.css',
    'renderer/fork/lucky-theme/lucky-theme.js',
    'renderer/fork/lucky-theme/lucky-theme.css',
    'renderer/fork/theme/ui-polish.css'
  ]) {
    const size = fs.statSync(path.join(ROOT, rel)).size;
    assert.ok(size < 60 * 1024, `${rel} excedeu 60 KB (${size} bytes)`);
  }
});

test('lucky-theme.css vence especificidade de #forkHub.fkc-root e sobrescreve tokens reais do Console', () => {
  const css = fs.readFileSync(path.join(ROOT, 'renderer/fork/lucky-theme/lucky-theme.css'), 'utf8');
  assert.match(css, /html\[data-lucky-theme\]\s+#forkHub\.fkc-root\s*\{/);
  assert.match(css, /--fkc-ink:\s*var\(--fk-lucky-text\)/);
  assert.match(css, /--fkc-ink-2:\s*var\(--fk-lucky-text2\)/);
  assert.match(css, /--fkc-sel-bg:\s*var\(--fk-lucky-focus\)/);
  assert.match(css, /--fkc-font:\s*var\(--fk-lucky-font\)/);
  assert.match(css, /#forkHub\.fkc-root\s+\.fkc-bar/);
  // o anel do tema raro passou a sair do token único do seletor (COR-DO-SELETOR-PLAN D6)
  assert.match(fs.readFileSync(path.join(ROOT, 'renderer/fork/util/anel.css'), 'utf8'), /html\[data-lucky-theme\]\s*\{\s*--fk-anel-cor:\s*var\(--fk-lucky-focus\)/);
});
