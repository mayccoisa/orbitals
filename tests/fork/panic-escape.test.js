'use strict';
// [FORK] Rota de escape de emergência para jogo travado em tela cheia (ex.: ROG Ally sem teclado):
// segurar LB + RB + View + Menu (0x0330) por 3s no XInput (sem depender de GameFront) ou clicar
// em "Forçar encerramento do jogo" no Guia.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const childProcess = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');

function loadPadwatchWithFakeSpawn() {
  const scripts = [];
  const procs = [];
  const realSpawn = childProcess.spawn;
  childProcess.spawn = (cmd, args) => {
    const ps1 = args[args.indexOf('-File') + 1];
    scripts.push(fs.readFileSync(ps1, 'utf8'));
    const p = new EventEmitter();
    p.stdout = new EventEmitter();
    p.stderr = new EventEmitter();
    p.kill = () => {};
    p.pid = 0;
    procs.push(p);
    return p;
  };
  const modPath = require.resolve('../../main/padwatch');
  delete require.cache[modPath];
  const padwatch = require(modPath);
  childProcess.spawn = realSpawn;
  return { padwatch, scripts, procs };
}

test('padwatch PowerShell detecta LB+RB+View+Menu (0x0330) por 3s sem GameFront e protege Start+Select', { skip: process.platform !== 'win32' }, () => {
  const { padwatch, scripts, procs } = loadPadwatchWithFakeSpawn();
  const cmdFile = path.join(os.tmpdir(), `orb-panic-cmd-${process.pid}.txt`);
  const panicSlots = [];
  let quitCalls = 0;
  try {
    padwatch.start('l3+r3', 900, () => { quitCalls += 1; }, {
      home: true,
      cmdFile,
      onPanic: slot => panicSlots.push(slot),
    });
    assert.equal(scripts.length, 1);
    const ps = scripts[0];
    assert.match(ps, /\$panicHeld = @\(0,0,0,0,0,0\)/);
    assert.match(
      ps,
      /\(\$b -band 0x0330\) -eq 0x0330.*-ge 3000.*Write-Output \("PANIC " \+ \$i\)/,
      'combo 0x0330 por 3000ms deve emitir PANIC <slot>'
    );
    const panicLine = ps.split(/\r?\n/).find(l => l.includes('Write-Output ("PANIC "'));
    assert.ok(panicLine, 'linha de PANIC deve existir');
    assert.ok(!panicLine.includes('GameFront'), 'PANIC não pode depender de GameFront (jogo travado ou Guia sem foco)');
    assert.match(
      ps,
      /\(\$b -band 0x0030\) -eq 0x0030 -and \(\$b -band 0x0330\) -ne 0x0330/,
      'Start+Select não deve disparar Guia enquanto o combo de pânico 0x0330 está pressionado'
    );

    // Simula saída real do helper PowerShell
    procs[0].stdout.emit('data', Buffer.from('PANIC 1\nPANIC\n', 'utf8'));
    assert.deepEqual(panicSlots, [1, -1]);
    assert.equal(quitCalls, 0, 'quando onPanic é fornecido, não cai no onQuit genérico');
  } finally {
    try { padwatch.stop(); } catch (e) { /* cleanup */ }
    fs.rmSync(cmdFile, { force: true });
  }
});

test('padwatch cai no onQuit quando onPanic não é passado', { skip: process.platform !== 'win32' }, () => {
  const { padwatch, procs } = loadPadwatchWithFakeSpawn();
  const cmdFile = path.join(os.tmpdir(), `orb-panic-fb-${process.pid}.txt`);
  let quitCalls = 0;
  try {
    padwatch.start('l3+r3', 900, () => { quitCalls += 1; }, { home: true, cmdFile });
    procs[0].stdout.emit('data', Buffer.from('PANIC 0\n', 'utf8'));
    assert.equal(quitCalls, 1);
  } finally {
    try { padwatch.stop(); } catch (e) { /* cleanup */ }
    fs.rmSync(cmdFile, { force: true });
  }
});

test('main.js, homemenu.js e renderer/home.js conectam forceEscapeFrozenGame e botão Forçar encerramento', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  assert.match(mainSrc, /onPanic:\s*slot => forceEscapeFrozenGame\(slot\)/);
  assert.match(mainSrc, /if \(then === 'forceQuit'\) \{ forceEscapeFrozenGame\(-1\); return; \}/);
  assert.match(mainSrc, /function forceEscapeFrozenGame\(slot\)/);
  assert.match(mainSrc, /padwatch\.rumblePad\(/);
  assert.match(mainSrc, /homemenu\.end\(\)/);
  assert.match(mainSrc, /launcher\.closeRunning\(0,/);
  assert.match(mainSrc, /win\.setAlwaysOnTop\(true, 'screen-saver'\)/);

  const hmSrc = fs.readFileSync(path.join(ROOT, 'main', 'homemenu.js'), 'utf8');
  assert.match(hmSrc, /if \(action === 'forceQuit'\)[\s\S]*onQuit\('forceQuit'\)/);

  const homeJs = fs.readFileSync(path.join(ROOT, 'renderer', 'home.js'), 'utf8');
  assert.match(homeJs, /id:\s*'forceQuit'/);
  assert.match(homeJs, /Forçar encerramento do jogo/);
  assert.match(homeJs, /LB \+ RB \+ View \+ Menu \(3s\)/);
});
