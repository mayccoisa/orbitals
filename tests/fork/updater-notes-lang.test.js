'use strict';
// Novidades no idioma da hora da leitura (revisão de 06/12/2026, R4): o check guardava as notas já escolhidas pelo idioma
// e o cache de 30 min mantinha o idioma antigo depois da troca. Agora o lastCheck guarda o corpo cru e o status aplica o
// idioma atual a cada leitura.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const AU = require(path.join(ROOT, 'main/fork/auto-updater.js'));

test('releaseNotesFor escolhe o idioma na leitura a partir do corpo cru', () => {
  const notes = { body: '## Novidades\n- Painel novo\n<!-- en -->\n## New\n- New panel' };
  assert.deepEqual(AU.releaseNotesFor(notes, 'pt').highlights, ['Painel novo']);
  assert.deepEqual(AU.releaseNotesFor(notes, 'en').highlights, ['New panel']);
  assert.equal(AU.releaseNotesFor(null, 'en'), null);
});

test('o lastCheck guarda o corpo cru e o status aplica o idioma atual em toda leitura', () => {
  const src = fs.readFileSync(path.join(ROOT, 'main/fork/auto-updater.js'), 'utf8');
  assert.ok(!/parseReleaseNotes\(notesForLang\(best\.body, i18n\.atual\(\)\)\)/.test(src), 'o check não fixa mais o idioma');
  assert.ok(/lastCheck = \{[^}]*\bnotes \}/.test(src), 'lastCheck guarda as notas cruas');
  assert.ok(/getState: \(\) => \(\{ \.\.\.withNotes\(status\)/.test(src), 'getState aplica o idioma atual');
  assert.ok(/return withNotes\(status\);/.test(src), 'o check em cache também');
});

// R3 (revisão de 06/12/2026): o corpo bilíngue com <!-- en --> aparecia inteiro, duplicado, nos clientes até a v1.27.0,
// que não conhecem o marcador. O corpo da release volta a ser só pt e o inglês vai num asset RELEASE-NOTES.en.md.
// Cópia fiel do parser da v1.27.0 (git show v1.27.0:main/fork/auto-updater.js), para provar o que o cliente antigo mostra.
function parseReleaseNotesV1270(markdown) {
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
      const clean = bMatch[1].replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim();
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

test('R3: o corpo da release sai só em pt e o inglês vai em RELEASE-NOTES.en.md', () => {
  const { releaseNotesFiles } = require(path.join(ROOT, 'scripts/fork-release.js'));
  const files = releaseNotesFiles('## Novidades\n- Painel novo', '## New\n- New panel');
  const body = files.find(f => f.name === 'RELEASE-NOTES.md');
  const en = files.find(f => f.name === 'RELEASE-NOTES.en.md');
  assert.ok(body && en, 'gera os dois arquivos');
  assert.ok(!/<!-- en -->|New panel/.test(body.content), 'o corpo não leva o inglês');
  // O cliente antigo lê o corpo e não mostra nada em inglês.
  const old = parseReleaseNotesV1270(body.content);
  assert.deepEqual(old.highlights, ['Painel novo']);
  assert.ok(!JSON.stringify(old).includes('New panel'));
  // Sem CHANGELOG.en.md da versão, não nasce asset vazio.
  assert.deepEqual(releaseNotesFiles('## Novidades\n- A', '').map(f => f.name), ['RELEASE-NOTES.md']);
});

test('R3: o cliente novo usa notes.en no inglês e cai no pt sem ele', () => {
  const notes = { body: '## Novidades\n- Painel novo', en: '## New\n- New panel' };
  assert.deepEqual(AU.releaseNotesFor(notes, 'en').highlights, ['New panel']);
  assert.deepEqual(AU.releaseNotesFor(notes, 'pt').highlights, ['Painel novo']);
  assert.deepEqual(AU.releaseNotesFor({ body: '## Novidades\n- Painel novo' }, 'en').highlights, ['Painel novo']);
});

test('R3: o check acha o asset RELEASE-NOTES.en.md e a escolha do pacote o ignora', () => {
  const rel = { tag_name: 'v1.30.0', assets: [
    { name: 'RELEASE-NOTES.en.md', size: 300, state: 'uploaded', url: 'https://api.github.com/x/1', browser_download_url: 'https://github.com/x/1' },
    { name: 'OrbitalsGame-1.30.0-windows.zip', size: 1000, state: 'uploaded' }
  ] };
  const a = AU.selectNotesEnAsset(rel);
  assert.equal(a && a.name, 'RELEASE-NOTES.en.md');
  assert.equal(AU.selectNotesEnAsset({ assets: [{ name: 'RELEASE-NOTES.en.md', size: 10 * 1024 * 1024 }] }), null, 'recusa tamanho fora do teto');
  assert.equal(AU.selectNotesEnAsset({ assets: [] }), null);
  const src = fs.readFileSync(path.join(ROOT, 'main/fork/auto-updater.js'), 'utf8');
  assert.ok(/notes\.en = /.test(src), 'o check grava o inglês em lastCheck.notes.en');
});
