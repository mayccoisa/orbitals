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
