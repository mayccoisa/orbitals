'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const lib = require('../../renderer/fork/desktop/desktop-library.js');
const cssPath = path.resolve(__dirname, '../../renderer/fork/desktop/desktop-library.css');

describe('desktop-library · regras puras e isolamento CSS', () => {
  it('formata horas no ano com unidade limpa', () => {
    assert.equal(lib.fmtYearHours(0), '0 h');
    assert.equal(lib.fmtYearHours(1800), '30 min');
    assert.equal(lib.fmtYearHours(3600 * 4.5), '4,5 h');
    assert.equal(lib.fmtYearHours(3600 * 42.3), '42 h');
  });

  it('soma apenas os buckets do ano corrente', () => {
    const buckets = [
      { key: '2025-11', totalSec: 9999 },
      { key: '2025-12', totalSec: 5000 },
      { key: '2026-01', totalSec: 3600 },
      { key: '2026-06', totalSec: 7200 },
      { key: '2026-12', totalSec: 1800 }
    ];
    assert.equal(lib.annualSecondsFromBuckets(buckets, 2026), 12600);
    assert.equal(lib.annualSecondsFromBuckets([], 2026), 0);
  });

  it('ordena plataformas por horas no ano, total e nome, deixando local vazia por último', () => {
    const plats = [
      { id: 'local', name: 'Jogos Locais', games: [] },
      { id: 'ps2', name: 'PlayStation 2', games: [{ id: 'a' }] },
      { id: 'steam', name: 'Steam', games: [{ id: 'b' }] },
      { id: 'sw', name: 'Nintendo Switch', games: [{ id: 'c' }] },
      { id: 'all', name: 'Todas', games: [{ id: 'a' }] }
    ];
    const ordered = lib.orderDesktopPlatforms(plats, { ps2: 5000, steam: 20000, sw: 5000 }, { ps2: 10000, sw: 30000 });
    assert.deepEqual(ordered.map(p => p.id), ['steam', 'sw', 'ps2', 'local']);
  });

  it('filtra sem acento e ordena por nome, mais jogados e recentes', () => {
    const entries = [
      { g: { id: '1', title: 'Élden Ring' } },
      { g: { id: '2', title: 'Celeste' } },
      { g: { id: '3', title: 'Hades II' } }
    ];
    const stats = {
      '1': { totalSec: 100, lastMs: 1000 },
      '2': { totalSec: 500, lastMs: 2000 },
      '3': { totalSec: 200, lastMs: 5000 }
    };
    assert.deepEqual(lib.filterAndSortEntries(entries, 'elden', 'az', stats).map(x => x.g.id), ['1']);
    assert.deepEqual(lib.filterAndSortEntries(entries, '', 'az', stats).map(x => x.g.id), ['2', '1', '3']);
    assert.deepEqual(lib.filterAndSortEntries(entries, '', 'played', stats).map(x => x.g.id), ['2', '3', '1']);
    assert.deepEqual(lib.filterAndSortEntries(entries, '', 'recent', stats).map(x => x.g.id), ['3', '2', '1']);
  });

  it('CSS respeita escopo Desktop, peso máximo 600 e modos de movimento reduzido', () => {
    const css = fs.readFileSync(cssPath, 'utf8');
    assert.doesNotMatch(css, /font-weight:\s*(700|800|900|bold)\b/i, 'nenhum peso acima de 600');
    assert.match(css, /body:not\(\.fkc-console-theme\) \.rc-shell/, 'escopado fora do Console');
    assert.match(css, /perf-low/, 'respeita perf-low');
    assert.match(css, /prefers-reduced-motion:\s*reduce/, 'respeita prefers-reduced-motion');
  });
});
