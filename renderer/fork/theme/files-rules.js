'use strict';
// [FORK] Regras dos Arquivos do Console, sem tela nem disco (docs/APPS-CONSOLE-PLAN.md, fatia 2).
(function (root) {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : k; // [FORK] idioma: util/i18n.js
  const locale = () => (root.FORK_I18N && root.FORK_I18N.current && root.FORK_I18N.current() === 'en' ? 'en-US' : 'pt-BR');

  const FILTERS = [
    { id: 'all', label: t('Tudo') }, { id: 'folder', label: t('Pastas') }, { id: 'image', label: t('Imagens') },
    { id: 'video', label: t('Vídeos') }, { id: 'audio', label: t('Áudio') }, { id: 'program', label: t('Programas') }
  ];
  const SORTS = [
    { id: 'name', label: t('Nome') }, { id: 'date', label: t('Data, do mais novo') }, { id: 'size', label: t('Tamanho, do maior') }
  ];
  const PLACES = {
    home: t('Pasta do usuário'), desktop: t('Área de Trabalho'), downloads: t('Downloads'), documents: t('Documentos'),
    pictures: t('Imagens'), videos: t('Vídeos'), music: t('Músicas')
  };
  const KINDS = { folder: t('Pasta'), image: t('Imagem'), video: t('Vídeo'), audio: t('Áudio'), doc: t('Documento'), archive: t('Compactado'), program: t('Programa'), other: t('Arquivo') };

  function sortEntries(list, sort) {
    const col = new Intl.Collator(locale(), { numeric: true, sensitivity: 'base' });
    const by = sort === 'date' ? (a, b) => b.mtime - a.mtime : sort === 'size' ? (a, b) => b.size - a.size : () => 0;
    return list.slice().sort((a, b) => (b.dir - a.dir) || by(a, b) || col.compare(a.name, b.name)); // pasta sempre antes
  }
  const filterEntries = (list, filter) => (!filter || filter === 'all' ? list : list.filter(e => e.kind === filter));

  function fmtSize(n) {
    let v = Math.max(0, Number(n) || 0), i = 0;
    const u = ['B', 'KB', 'MB', 'GB', 'TB'];
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return `${v.toLocaleString(locale(), { maximumFractionDigits: i > 1 && v < 100 ? 1 : 0 })} ${u[i]}`;
  }
  const fmtDate = ms => new Date(ms).toLocaleDateString(locale(), { day: '2-digit', month: 'short', year: 'numeric' });

  /** "C:\\Jogos\\Mods" → C:, Jogos, Mods, cada um com o próprio caminho. */
  function crumbs(dir) {
    const sep = String(dir).includes('\\') ? '\\' : '/';
    const parts = String(dir || '').split(sep).filter(Boolean);
    return parts.map((name, i) => ({ name, path: (sep === '/' ? '/' : '') + parts.slice(0, i + 1).join(sep) + (i === 0 && sep === '\\' ? sep : '') }));
  }

  /** Opções do X. Só entra o que dá para fazer com este item, nesta pasta, agora. */
  function menuFor({ entry = null, writable = false, inDir = false, clip = null, favorite = false, job = false, grid = true } = {}) {
    const out = [];
    const add = (id, label, sub) => out.push(sub ? { id, label, sub } : { id, label });
    if (job) add('cancel', t('Cancelar a operação'));
    if (entry && !entry.drive) {
      add('open', t('Abrir'));
      if (!entry.link) add('copy', t('Copiar'));
      if (writable && !entry.link) add('cut', t('Recortar'));
    }
    if (clip && inDir && writable && !job) add('paste', t('Colar aqui'), clip.names.length > 1 ? t('{n} itens', { n: clip.names.length }) : clip.names[0]);
    if (entry && !entry.drive) {
      if (writable && !job && /\.zip$/i.test(entry.name) && !entry.dir) add('extract', t('Extrair aqui'));
      if (writable && !job) add('rename', t('Renomear'));
    }
    if (entry && !entry.drive) add('favorite', favorite ? t('Tirar dos favoritos') : t('Pôr nos favoritos'));
    if (inDir && writable) add('mkdir', t('Nova pasta'));
    if (inDir) { add('sort', t('Ordenar')); add('view', grid ? t('Ver em lista') : t('Ver em grade')); }
    if (entry && !entry.drive && writable && !job) add('trash', t('Mover para a Lixeira'));
    return out;
  }

  const api = { FILTERS, SORTS, PLACES, KINDS, sortEntries, filterEntries, fmtSize, fmtDate, crumbs, menuFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_FILES_RULES = api;
})(typeof window !== 'undefined' ? window : globalThis);
