'use strict';
// docs/ALLY-MODO-CONTROLE-PLAN.md, fatia 1: módulo do modo dos analógicos do ROG Ally com um chip falso
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createAllyController, parseHelperOutput, buildHelperScript } = require('../../main/fork/ally-controller');
const { execFileSync } = require('child_process');

function tmpDir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'ally-test-')); }

// chip falso: registra cada chamada; `pid` vazio = aparelho sem Ally
function fakeChip({ pid = '1B4C', failSets = 0 } = {}) {
  const calls = [];
  let fails = failSets;
  const runHelper = async (action, mode) => {
    calls.push({ action, mode });
    if (!pid) return { ok: true, found: false, pid: '', error: '' };
    if (action === 'set' && fails > 0) { fails--; return { ok: false, found: true, pid, error: 'setfeature 31' }; }
    return { ok: true, found: true, pid, error: '' };
  };
  return { calls, runHelper };
}

const instantTimer = fn => { setImmediate(fn); return 0; };
const make = (dir, chip, extra = {}) => createAllyController({ dataDir: dir, runHelper: chip.runHelper, setTimer: instantTimer, log: () => {}, ...extra });
const readCfg = dir => JSON.parse(fs.readFileSync(path.join(dir, 'ally-config.json'), 'utf8'));

test('ao ligar manda modo controle (D2) e acha o Ally X como testado', async () => {
  const dir = tmpDir(); const chip = fakeChip();
  const ally = make(dir, chip);
  const r = await ally.startup();
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(chip.calls, [{ action: 'set', mode: 1 }]);
  const st = ally.getState();
  assert.strictEqual(st.available, true);
  assert.strictEqual(st.model, 'ROG Ally X');
  assert.strictEqual(st.tested, true);
  assert.strictEqual(st.applied, 'controle');
  assert.strictEqual(st.mode, 'controle');
});

test('Ally comum aparece como não testado (D8)', async () => {
  const dir = tmpDir(); const chip = fakeChip({ pid: '1ABE' });
  const ally = make(dir, chip);
  await ally.detect();
  assert.strictEqual(ally.getState().model, 'ROG Ally');
  assert.strictEqual(ally.getState().tested, false);
});

test('Desktop escolhido na mão não volta ao religar; Automático fica salvo (D5)', async () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'ally-config.json'), JSON.stringify({ mode: 'desktop' }));
  const a1 = make(dir, fakeChip());
  await a1.startup();
  assert.strictEqual(a1.getState().mode, 'controle');
  assert.strictEqual(readCfg(dir).mode, 'controle');

  fs.writeFileSync(path.join(dir, 'ally-config.json'), JSON.stringify({ mode: 'auto' }));
  const chip = fakeChip();
  const a2 = make(dir, chip);
  await a2.startup();
  assert.strictEqual(a2.getState().mode, 'auto');
  assert.strictEqual(a2.getState().applied, 'controle');
  assert.deepStrictEqual(chip.calls, [{ action: 'set', mode: 1 }]);
});

// (22/12/2026) este teste exigia que o modo repetido fosse ignorado: era o defeito que o dono viu no Guia
test('setMode desktop manda 0x03, salva, e escolher o mesmo modo de novo vai ao chip', async () => {
  const dir = tmpDir(); const chip = fakeChip();
  const ally = make(dir, chip);
  await ally.startup();
  const r = await ally.setMode('desktop');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.state.applied, 'desktop');
  assert.strictEqual(readCfg(dir).mode, 'desktop');
  await ally.setMode('desktop');
  assert.deepStrictEqual(chip.calls.map(c => c.mode), [1, 3, 3]);
});

test('modo inválido é recusado sem falar com o chip', async () => {
  const dir = tmpDir(); const chip = fakeChip();
  const ally = make(dir, chip);
  const r = await ally.setMode('turbo');
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.reason, 'invalid');
  assert.strictEqual(chip.calls.length, 0);
  assert.strictEqual(fs.existsSync(path.join(dir, 'ally-config.json')), false);
});

test('aparelho sem Ally: nada é mandado depois da procura', async () => {
  const dir = tmpDir(); const chip = fakeChip({ pid: '' });
  const ally = make(dir, chip);
  const r = await ally.startup();
  assert.strictEqual(r.reason, 'no-device');
  const s = await ally.setMode('desktop');
  assert.strictEqual(s.ok, false);
  assert.strictEqual(s.reason, 'no-device');
  assert.strictEqual(chip.calls.length, 1);
  assert.strictEqual(ally.getState().available, false);
});

test('falha no boot tenta de novo uma vez', async () => {
  const dir = tmpDir(); const chip = fakeChip({ failSets: 1 });
  const ally = make(dir, chip);
  const r = await ally.startup();
  assert.strictEqual(r.ok, true);
  assert.strictEqual(chip.calls.length, 2);
  assert.strictEqual(ally.getState().applied, 'controle');
});

test('config ilegível vira modo controle', async () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'ally-config.json'), '{quebrado');
  const ally = make(dir, fakeChip());
  assert.strictEqual(ally.getState().mode, 'controle');
});

test('fora do Windows nada roda', async () => {
  const dir = tmpDir();
  const ally = createAllyController({ dataDir: dir, platform: 'linux', log: () => {} });
  assert.strictEqual(ally.getState().supported, false);
  assert.strictEqual((await ally.startup()).reason, 'unsupported');
});

test('parseHelperOutput lê a última linha JSON e recusa PID estranho', () => {
  assert.deepStrictEqual(parseHelperOutput('lixo\r\n{"ok":true,"found":true,"pid":"1B4C"}\r\n'),
    { ok: true, found: true, pid: '1B4C', error: '', keys: '', warn: '' });
  assert.strictEqual(parseHelperOutput('{"ok":true,"found":true,"pid":"../x"}').pid, '');
  assert.strictEqual(parseHelperOutput('').ok, false);
  assert.strictEqual(parseHelperOutput('{nao json').ok, false);
});

test('falha do ajudante não vira "sem Ally" e a procura acontece de novo (revisão)', async () => {
  const dir = tmpDir();
  let n = 0;
  const calls = [];
  const runHelper = async (action, mode) => {
    calls.push({ action, mode });
    if (n++ < 2) return { ok: false, found: false, pid: '', error: 'tempo esgotado (20 s)' };
    return { ok: true, found: true, pid: '1B4C', error: '' };
  };
  const ally = createAllyController({ dataDir: dir, runHelper, setTimer: instantTimer, log: () => {} });
  const r = await ally.startup(); // 1ª e 2ª tentativa falham
  assert.strictEqual(r.reason, 'error');
  assert.strictEqual(ally.getState().detected, false);
  await ally.detect(); // a procura seguinte acha o Ally
  assert.strictEqual(ally.getState().available, true);
  const s = await ally.setMode('desktop');
  assert.strictEqual(s.ok, true);
  assert.strictEqual(s.state.applied, 'desktop');
});

test('repique no botão: só o último modo pedido vai para o chip', async () => {
  const dir = tmpDir();
  const calls = [];
  let release;
  const gate = new Promise(r => { release = r; });
  const runHelper = async (action, mode) => {
    calls.push(mode);
    if (calls.length === 1) await gate; // a 1ª troca ainda está rodando
    return { ok: true, found: true, pid: '1B4C', error: '' };
  };
  const ally = createAllyController({ dataDir: dir, runHelper, setTimer: instantTimer, log: () => {} });
  const first = ally.setMode('desktop');
  await new Promise(r => setImmediate(r));
  const others = [ally.setMode('controle'), ally.setMode('desktop'), ally.setMode('controle')];
  await new Promise(r => setTimeout(r, 50)); // os três pedidos chegam enquanto a 1ª troca ainda roda
  release();
  await Promise.all([first, ...others]);
  assert.deepStrictEqual(calls, [3, 1]);
  assert.strictEqual(ally.getState().applied, 'controle');
});

test('script do ajudante: sem marcadores e PowerShell aceita a sintaxe', { skip: process.platform !== 'win32' }, () => {
  const s = buildHelperScript("C:\\dados d'Orbitals\\ally\\ally-x.dll");
  assert.ok(!s.includes('__DLL__') && !s.includes('__CS__'));
  assert.ok(s.includes("$dll = 'C:\\dados d''Orbitals\\ally\\ally-x.dll'"));
  assert.ok(s.includes("-replace '\\.dll$'") && s.includes("-split '\\|', 2"));
  const f = path.join(tmpDir(), 'helper.ps1');
  fs.writeFileSync(f, s, 'utf8');
  const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    `$e = $null; [void][System.Management.Automation.Language.Parser]::ParseFile('${f.replace(/'/g, "''")}', [ref]$null, [ref]$e); $e.Count`], { encoding: 'utf8' });
  assert.strictEqual(out.trim(), '0');
});

// ---- fatia 2: Automático (D1) ----
async function autoAlly(dir, extra) {
  fs.writeFileSync(path.join(dir, 'ally-config.json'), JSON.stringify({ mode: 'auto' }));
  const chip = fakeChip();
  const ally = make(dir, chip, extra);
  return { ally, chip };
}

test('Automático: Console → controle, jogo → controle, Desktop → desktop, área de trabalho → desktop', async () => {
  const { ally, chip } = await autoAlly(tmpDir());
  await ally.setContext({ theme: 'console' }, 'tema ao abrir'); // antes do boot: só guarda
  assert.strictEqual(chip.calls.length, 0);
  await ally.startup();
  assert.deepStrictEqual(chip.calls.map(c => c.mode), [1]);

  await ally.setContext({ onDesktop: true }, 'área de trabalho');
  assert.strictEqual(ally.getState().applied, 'desktop');
  await ally.setContext({ onDesktop: false }, 'Orbitals em foco');
  assert.strictEqual(ally.getState().applied, 'controle');

  await ally.setContext({ theme: 'padrao' }, 'Modo Desktop');
  assert.strictEqual(ally.getState().applied, 'desktop');
  await ally.setContext({ inGame: true }, 'jogo abriu');
  assert.strictEqual(ally.getState().applied, 'controle');
  await ally.setContext({ onDesktop: true }, 'área de trabalho com jogo aberto');
  assert.strictEqual(ally.getState().applied, 'controle', 'jogo aberto vence a área de trabalho');
  await ally.setContext({ inGame: false, onDesktop: false }, 'jogo fechou');
  assert.strictEqual(ally.getState().applied, 'desktop', 'volta ao Modo Desktop');
  assert.deepStrictEqual(chip.calls.map(c => c.mode), [1, 3, 1, 3, 1, 3]);
});

test('Automático: Orbitals aberto no Modo Desktop vai para desktop logo depois do controle do boot (D2/D5)', async () => {
  const { ally, chip } = await autoAlly(tmpDir());
  await ally.setContext({ theme: 'padrao' }, 'tema ao abrir');
  await ally.startup();
  assert.deepStrictEqual(chip.calls.map(c => c.mode), [1, 3]);
  assert.strictEqual(ally.getState().autoTarget, 'desktop');
});

test('fora do Automático o contexto não troca o modo', async () => {
  const dir = tmpDir(); const chip = fakeChip();
  const ally = make(dir, chip);
  await ally.startup();
  await ally.setContext({ theme: 'padrao' }, 'Modo Desktop');
  await ally.setContext({ inGame: true }, 'jogo abriu');
  await ally.setMode('desktop');
  await ally.setContext({ inGame: false, onDesktop: true }, 'x');
  assert.deepStrictEqual(chip.calls.map(c => c.mode), [1, 3]);
});

test('escolher Automático aplica na hora o modo do contexto; valores estranhos são ignorados', async () => {
  const dir = tmpDir(); const chip = fakeChip();
  const ally = make(dir, chip);
  await ally.startup();
  await ally.setContext({ theme: 'padrao', inGame: 'sim', onDesktop: 1 }, 'x');
  const r = await ally.setMode('auto');
  assert.strictEqual(r.state.applied, 'desktop');
  await ally.setContext({ theme: 'turbo' }, 'x');
  assert.strictEqual(ally.getState().autoTarget, 'desktop');
  assert.deepStrictEqual(chip.calls.map(c => c.mode), [1, 3]);
});

test('Automático: depois de uma falha, foco e jogo esperam 60 s antes de tentar de novo (revisão)', async () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'ally-config.json'), JSON.stringify({ mode: 'auto' }));
  let t = 1000;
  let failing = false;
  const calls = [];
  const runHelper = async (action, mode) => {
    calls.push(mode);
    return failing ? { ok: false, found: true, pid: '1B4C', error: 'setfeature 31' } : { ok: true, found: true, pid: '1B4C', error: '' };
  };
  const ally = createAllyController({ dataDir: dir, runHelper, setTimer: instantTimer, now: () => t, log: () => {} });
  await ally.startup();
  failing = true;
  await ally.setContext({ onDesktop: true }, 'área de trabalho'); // falha
  await ally.setContext({ onDesktop: false }, 'foco');            // já é controle: nada
  await ally.setContext({ onDesktop: true }, 'área de trabalho'); // pausado
  assert.deepStrictEqual(calls, [1, 3]);
  t += 61000; failing = false;
  await ally.setContext({ onDesktop: false }, 'foco');
  await ally.setContext({ onDesktop: true }, 'área de trabalho');
  assert.deepStrictEqual(calls, [1, 3, 3]);
  assert.strictEqual(ally.getState().applied, 'desktop');
});

test('Automático: voltar ao modo de antes enquanto uma troca roda não é perdido (revisão)', async () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'ally-config.json'), JSON.stringify({ mode: 'auto' }));
  const calls = [];
  let release = null;
  const runHelper = async (action, mode) => {
    calls.push(mode);
    if (calls.length === 2) await new Promise(r => { release = r; }); // a troca para desktop demora
    return { ok: true, found: true, pid: '1B4C', error: '' };
  };
  const ally = createAllyController({ dataDir: dir, runHelper, setTimer: instantTimer, log: () => {} });
  await ally.startup();
  const a = ally.setContext({ onDesktop: true }, 'área de trabalho');
  await new Promise(r => setTimeout(r, 20));
  const b = ally.setContext({ onDesktop: false }, 'foco'); // volta antes de a troca acabar
  release();
  await Promise.all([a, b]);
  assert.deepStrictEqual(calls, [1, 3, 1]);
  assert.strictEqual(ally.getState().applied, 'controle');
});

// (fatia 3, D6) aviso a cada troca: só quando o chip aceita um modo diferente, com a origem certa
test('aviso de troca: boot, escolha e Automático chegam com a origem; modo igual não avisa', async () => {
  const dir = tmpDir();
  const chip = fakeChip();
  const seen = [];
  const ally = make(dir, chip, { onModeChanged: e => seen.push(`${e.source}:${e.hw}`) });
  await ally.startup();
  await ally.setMode('controle'); // já está em controle: nada novo
  await ally.setMode('desktop');
  await ally.setMode('auto'); // Console, sem jogo → controle
  await ally.setContext({ onDesktop: true }, 'área de trabalho');
  assert.deepStrictEqual(seen, ['boot:controle', 'user:desktop', 'user:controle', 'auto:desktop']);
});

test('aviso de troca que lança erro não derruba a troca', async () => {
  const chip = fakeChip();
  const ally = make(tmpDir(), chip, { onModeChanged: () => { throw new Error('tela fechada'); } });
  await ally.startup();
  const r = await ally.setMode('desktop');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(ally.getState().applied, 'desktop');
});

// ---- M1/M2 abrindo o Guia, gravados no chip (22/12/2026) ----
function chipComTeclas(over = {}) {
  const calls = [];
  return { calls, runHelper: async (action, mode, keys = 0) => { calls.push([action, mode, keys]); return { ok: true, found: true, pid: '1B4C', error: '', keys: keys ? 'ok' : '', ...over }; } };
}

test('M1/M2: com F13 escolhido, o boot e cada troca de modo gravam as teclas', async () => {
  const dir = tmpDir(); const chip = chipComTeclas(); const on = [];
  const ally = make(dir, chip, { guideKeys: () => true, onKeys: x => on.push(x) });
  await ally.startup();
  await ally.setMode('desktop');
  assert.deepStrictEqual(chip.calls, [['set', 1, 1], ['set', 3, 1]]);
  assert.deepStrictEqual(on, [true, true]);
  assert.strictEqual(readCfg(dir).keysBound, true);
});

test('M1/M2: quem não escolheu F13 nunca tem os botões mexidos; quem desliga volta ao padrão uma vez', async () => {
  const dir = tmpDir(); const chip = chipComTeclas(); const on = [];
  const ally = make(dir, chip, { guideKeys: () => false, onKeys: x => on.push(x) });
  await ally.startup();
  await ally.reapply('volta da suspensão');
  assert.deepStrictEqual(chip.calls, [['set', 1, 0]]);
  await ally.setGuideKeys(true);
  await ally.reapply('depois do Armoury Crate');
  await ally.setGuideKeys(false);
  await ally.reapply('volta da suspensão');
  assert.deepStrictEqual(chip.calls.slice(1), [['set', 1, 1], ['set', 1, 1], ['set', 1, 2]]);
  assert.deepStrictEqual(on, [true, true, false]);
  assert.strictEqual('keysBound' in readCfg(dir), false);
});

test('M1/M2: o chip recusar as teclas não derruba a troca de modo, e o log conta', async () => {
  const dir = tmpDir(); const logs = [];
  const ally = make(dir, chipComTeclas({ keys: 'setfeature 31' }), { guideKeys: () => true, log: (...x) => logs.push(x.join(' ')), onKeys: () => assert.fail('não gravou') });
  assert.strictEqual((await ally.startup()).ok, true);
  assert.ok(logs.some(l => l.includes('M1/M2 não gravados') && l.includes('setfeature 31')));
});

test('M1/M2: o C# de verdade compila e o bloco enviado é o do Handheld Companion', { skip: process.platform !== 'win32' }, async () => {
  const s = buildHelperScript('C:\\x.dll');
  const cs = s.slice(s.indexOf("$src = @'") + 9, s.indexOf("\n'@"));
  const probe = cs.replace(/using \(var h = CreateFile\(p, 0xC0000000[^\n]*\n\s*if \(h\.IsInvalid\) return "open[^\n]*/g, '{').replace(/return HidD_SetFeature\(h, buf, buf\.Length\) \? "ok"[^;]*;/g, 'return BitConverter.ToString(buf);');
  const f = path.join(tmpDir(), 'p.ps1');
  fs.writeFileSync(f, "\ufeff$src = @'" + probe + "\n'@\nAdd-Type -TypeDefinition $src\n1, 2 | % { [OrbitalsAllyHid]::SetKeys('', $_) }", 'utf8');
  const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', f], { encoding: 'utf8' }).trim().split(/\r?\n/);
  const hex = o => { const b = Buffer.alloc(64); for (const [i, v] of Object.entries(o)) b[i] = v; return b.toString('hex').toUpperCase().match(/../g).join('-'); };
  assert.deepStrictEqual(out, [
    hex({ 0: 0x5A, 1: 0xD1, 2: 2, 3: 8, 4: 0x2C, 5: 2, 7: 0x28, 27: 2, 29: 0x30 }),
    hex({ 0: 0x5A, 1: 0xD1, 2: 2, 3: 8, 4: 0x2C, 5: 2, 7: 0x8E, 16: 2, 18: 0x8E, 27: 2, 29: 0x8F, 38: 2, 40: 0x8F })
  ]);
});

test('M1/M2: chip que some na volta da suspensão é regravado sozinho, e a troca de modo continua funcionando', async () => {
  const dir = tmpDir(); const chip = chipComTeclas(); let fora = 0;
  const real = chip.runHelper;
  chip.runHelper = async (...a) => { const r = await real(...a); return fora-- > 0 ? { ok: true, found: false, pid: '', error: '', keys: '' } : r; };
  const ally = make(dir, chip, { guideKeys: () => true });
  await ally.startup();
  fora = 2;
  assert.strictEqual((await ally.reapply('volta da suspensão')).ok, true);
  assert.strictEqual(chip.calls.length, 4, 'boot + 2 sem achar + 1 que gravou');
  fora = 9;
  assert.strictEqual((await ally.reapply('volta da suspensão')).ok, false);
  assert.strictEqual(chip.calls.length, 10, 'desiste depois de 6');
  fora = 0;
  assert.strictEqual((await ally.setMode('desktop')).ok, true);
});
