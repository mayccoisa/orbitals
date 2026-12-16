'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const lib = require('../../renderer/fork/desktop/desktop-library.js');
const flt = require('../../renderer/fork/desktop/desktop-library-filters.js');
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

  it('desktop-library-filters: multi-plataforma, instalação, status, conquistas, gênero e Z–A', () => {
    const entries = [
      { g: { id: 'g1', title: 'Alpha', installed: true, info: { genres: 'Ação; RPG' } }, platId: 'steam', sh: { id: 'steam' } },
      { g: { id: 'g2', title: 'Beta', installed: false, info: { genres: ['Indie', 'Ação'] } }, platId: 'steam', sh: { id: 'steam' } },
      { g: { id: 'g3', title: 'Gamma', installed: true, info: { genres: 'Corrida' } }, platId: 'ps2', sh: { id: 'ps2' } },
      { g: { id: 'g4', title: 'Delta', installed: true }, platId: 'sw', sh: { id: 'sw' } }
    ];
    const stats = {
      g1: { totalSec: 100, lastMs: 1000 },
      g2: { totalSec: 0, lastMs: 0 },
      g3: { totalSec: 600, lastMs: 5000 },
      g4: { totalSec: 300, lastMs: 3000 }
    };
    const gameCfgMap = { g1: { status: 'Playing' }, g3: { status: 'Beaten' } };
    const achMap = { g1: { earned: 10, total: 10 }, g3: { earned: 2, total: 10 } };
    const achFor = g => achMap[g.id] || null;
    const opts = { stats, gameCfgMap, achFor, defaultShowNotInstalled: false };

    // Padrão: esconde não instalado (g2), ordena A-Z
    const def = flt.createDefaultState();
    assert.deepEqual(flt.applyFiltersAndSort(entries, def, opts).map(x => x.g.id), ['g1', 'g4', 'g3']);

    // Ordenação Z-A
    assert.deepEqual(flt.applyFiltersAndSort(entries, { ...def, sort: 'za' }, opts).map(x => x.g.id), ['g3', 'g4', 'g1']);

    // Filtro explícito de não instalados traz g2
    assert.deepEqual(flt.applyFiltersAndSort(entries, { ...def, install: ['not_installed'] }, opts).map(x => x.g.id), ['g2']);

    // Multi-plataforma (ps2 + sw)
    assert.deepEqual(flt.applyFiltersAndSort(entries, { ...def, platforms: ['ps2', 'sw'] }, opts).map(x => x.g.id), ['g4', 'g3']);

    // Status do jogo
    assert.deepEqual(flt.applyFiltersAndSort(entries, { ...def, statuses: ['Beaten'] }, opts).map(x => x.g.id), ['g3']);

    // Conquistas (100% concluído)
    assert.deepEqual(flt.applyFiltersAndSort(entries, { ...def, achievements: ['completed'] }, opts).map(x => x.g.id), ['g1']);

    // Gênero (com não instalados liberados)
    assert.deepEqual(flt.applyFiltersAndSort(entries, { ...def, genres: ['acao'], install: ['installed', 'not_installed'] }, opts).map(x => x.g.id), ['g1', 'g2']);

    // Facetas e contagem de filtros ativos
    const facets = flt.buildFacets(entries, { meta: { steam: { short: 'Steam' }, ps2: { short: 'PS2' }, sw: { short: 'Switch' } }, gameCfgMap, achFor });
    assert.equal(facets.hasNotInstalled, true);
    assert.equal(facets.platforms.length, 3);
    assert.equal(facets.genres.length, 4);
    assert.equal(flt.countActiveFilters({ ...def, platforms: ['ps2', 'sw'], genres: ['acao'] }), 3);
  });
});
