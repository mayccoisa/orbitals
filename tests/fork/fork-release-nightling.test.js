'use strict';
// [FORK] Canal Nightling (docs/NIGHTLING-PLAN.md, fatia 2): cálculo da versão e a guarda de branch do comando
// `node scripts/fork-release.js nightling`. Só funções puras e o --dry-run numa cópia temporária: sem rede, sem
// tocar no git do repositório.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const { nextNightlingVersion, assertNightlingBranch } = require('../../scripts/fork-release');

const ROOT = path.join(__dirname, '..', '..');
const mkTemp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'orb-nightling-test-'));

test('nightling: calcula a próxima versão a partir das tags', () => {
  // sem tag nightling: N = 1
  assert.deepEqual(nextNightlingVersion(['v1.37.0', 'v1.36.4']), {
    base: '1.38.0', n: 1, version: '1.38.0-nightling.1', tag: 'v1.38.0-nightling.1'
  });

  // com .1 e .2 da mesma base: sobe para .3
  assert.deepEqual(nextNightlingVersion(['v1.37.0', 'v1.38.0-nightling.1', 'v1.38.0-nightling.2']), {
    base: '1.38.0', n: 3, version: '1.38.0-nightling.3', tag: 'v1.38.0-nightling.3'
  });

  // última estável 1.37.0: base 1.38.0
  assert.equal(nextNightlingVersion(['v1.37.0']).base, '1.38.0');

  // tags nightling de bases antigas são ignoradas
  assert.deepEqual(nextNightlingVersion(['v1.38.0', 'v1.37.0-nightling.5', 'v1.39.0-nightling.2']), {
    base: '1.39.0', n: 3, version: '1.39.0-nightling.3', tag: 'v1.39.0-nightling.3'
  });

  // aceita tag estável sem o "v"
  assert.deepEqual(nextNightlingVersion(['1.36.4']), {
    base: '1.37.0', n: 1, version: '1.37.0-nightling.1', tag: 'v1.37.0-nightling.1'
  });
});

test('nightling: sem tag estável não há base', () => {
  assert.throws(() => nextNightlingVersion(['v1.38.0-nightling.1']), /tag estável/);
  assert.throws(() => nextNightlingVersion([]), /tag estável/);
});

test('nightling: só a branch nightling gera Nightling', () => {
  assert.equal(assertNightlingBranch('nightling'), 'nightling');
  assert.throws(() => assertNightlingBranch('feat/nightling'), /só roda na branch "nightling"/);
  assert.throws(() => assertNightlingBranch('main'), /só roda na branch "nightling"/);
  assert.throws(() => assertNightlingBranch(''), /detached HEAD/);
});

function hasGit() {
  try { execFileSync('git', ['--version'], { stdio: 'ignore' }); return true; } catch { return false; }
}

test('nightling --dry-run: imprime o plano sem gravar arquivo, sem commit e sem tag nova', { skip: !hasGit() }, () => {
  const tmp = mkTemp();
  try {
    fs.mkdirSync(path.join(tmp, 'scripts'), { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'scripts', 'fork-release.js'), path.join(tmp, 'scripts', 'fork-release.js'));
    const pkgPath = path.join(tmp, 'package.json');
    const changelogPath = path.join(tmp, 'CHANGELOG.md');
    const pkgAntes = JSON.stringify({ name: 'orbitals-game', productName: 'Orbitals Game', version: '1.36.4' }, null, 2) + '\n';
    const changelogAntes = '# Changelog\n\n## [1.36.4] - 2026-12-12\n\n- algo\n';
    fs.writeFileSync(pkgPath, pkgAntes);
    fs.writeFileSync(changelogPath, changelogAntes);

    execFileSync('git', ['init', '-b', 'nightling'], { cwd: tmp, stdio: 'ignore' });
    execFileSync('git', ['-c', 'user.email=test@example.com', '-c', 'user.name=Teste', 'add', '-A'], { cwd: tmp, stdio: 'ignore' });
    execFileSync('git', ['-c', 'user.email=test@example.com', '-c', 'user.name=Teste', 'commit', '-m', 'inicial'], { cwd: tmp, stdio: 'ignore' });
    execFileSync('git', ['tag', 'v1.37.0'], { cwd: tmp, stdio: 'ignore' });

    const childEnv = { ...process.env };
    if (process.versions.electron) childEnv.ELECTRON_RUN_AS_NODE = '1';
    else delete childEnv.ELECTRON_RUN_AS_NODE;

    const out = execFileSync(process.execPath, ['scripts/fork-release.js', 'nightling', '--dry-run'], {
      cwd: tmp, env: childEnv, encoding: 'utf8'
    });

    assert.match(out, /DRY-RUN/);
    assert.match(out, /1\.38\.0-nightling\.1/);
    assert.match(out, /v1\.38\.0-nightling\.1/);

    assert.equal(fs.readFileSync(pkgPath, 'utf8'), pkgAntes, 'package.json fica intacto');
    assert.equal(fs.readFileSync(changelogPath, 'utf8'), changelogAntes, 'CHANGELOG.md fica intacto');
    assert.equal(execFileSync('git', ['rev-list', '--count', 'HEAD'], { cwd: tmp, encoding: 'utf8' }).trim(), '1', 'nenhum commit novo');
    assert.deepEqual(
      execFileSync('git', ['tag', '-l'], { cwd: tmp, encoding: 'utf8' }).split(/\r?\n/).map(s => s.trim()).filter(Boolean),
      ['v1.37.0'],
      'nenhuma tag nova'
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
