'use strict';
// [FORK] Mods na nuvem: regras puras da área "Na nuvem", iguais nos dois modos (docs/MODS-NUVEM-PLAN.md, fatia 4).
// Diz em que estado o jogo está, quais ações cabem e os textos. Sem DOM e sem IPC; a tela é da mods-cloud-ui.js.
(function (root) {
  const t = (k, p) => { if (root.FORK_I18N) return root.FORK_I18N.t(k, p); if (k && typeof k === 'object') k = p && +p.n === 1 ? k.one : k.other; return p ? String(k).replace(/\{(\w+)\}/g, (m, x) => p[x] != null ? p[x] : m) : k; }; // [FORK] idioma: util/i18n.js
  const lang = () => (root.FORK_I18N && root.FORK_I18N.current && root.FORK_I18N.current() === 'en' ? 'en-US' : 'pt-BR');

  function fmtSize(bytes) {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n < 0) return '';
    if (n < 1024) return `${Math.round(n)} B`;
    const units = ['KB', 'MB', 'GB', 'TB'];
    let v = n / 1024;
    let i = 0;
    while (Number(v.toFixed(v < 10 ? 1 : 0)) >= 1024 && i < units.length - 1) { v /= 1024; i += 1; }
    return `${v.toLocaleString(lang(), { maximumFractionDigits: v < 10 ? 1 : 0 })} ${units[i]}`;
  }

  function fmtWhen(iso) {
    const d = new Date(iso || NaN);
    if (Number.isNaN(d.getTime())) return '';
    const dia = d.toLocaleDateString(lang(), { day: '2-digit', month: '2-digit', year: 'numeric' });
    const hora = d.toLocaleTimeString(lang(), { hour: '2-digit', minute: '2-digit' });
    return t('{dia} às {hora}', { dia, hora });
  }

  const nMods = n => t({ one: '1 mod', other: '{n} mods' }, { n });

  const PHASES = {
    lendo: () => t('Lendo os mods'), enviando: () => t('Enviando para a nuvem'), baixando: () => t('Baixando da nuvem'),
    copiando: () => t('Copiando do gerenciador'), aplicando: () => t('Aplicando no jogo')
  };
  const KINDS = {
    enviar: () => t('Preparando o envio'), baixar: () => t('Preparando o download'), remover: () => t('Tirando da nuvem'), importar: () => t('Lendo o gerenciador')
  };

  /** Texto, porcentagem e se ainda dá para cancelar. Total zero = ainda sem medida: sem número e sem barra cheia. */
  function progressView(kind, ev) {
    const fase = (ev && ev.fase) || '';
    const total = Number(ev && ev.total) || 0;
    const medido = total > 0 && fase !== 'aplicando';
    const pct = medido ? Math.max(0, Math.min(100, Math.floor((Number(ev.feito) || 0) * 100 / total))) : null;
    return {
      texto: (PHASES[fase] || KINDS[kind] || (() => t('Trabalhando nos mods')))(),
      pct,
      medida: medido && (fase === 'enviando' || fase === 'baixando') ? t('{feito} de {total}', { feito: fmtSize(ev.feito), total: fmtSize(total) }) : '',
      podeCancelar: fase !== 'aplicando' && kind !== 'remover'
    };
  }

  /** O que a pessoa vê e pode fazer. `cloud` é a resposta de modsCloudState; null = ainda consultando. */
  function cloudView(cloud, { localCount = 0, conferindo = false, conflito = null } = {}) {
    const act = (id, label, primary = false) => ({ id, label, primary });
    const base = { estado: 'consultando', titulo: t('Na nuvem'), texto: t('Consultando a nuvem'), nomes: [], acoes: [], tirar: false, tom: '' };
    if (!cloud) return base;
    if (cloud.erro) {
      if (cloud.erro.codigo === 'SEM_CONTA') return { ...base, estado: 'sem-conta', texto: cloud.erro.mensagem, acoes: [act('entrar', t('Entrar na conta'), true)] };
      return { ...base, estado: 'erro', tom: 'aviso', texto: cloud.erro.mensagem, acoes: [act('atualizar', t('Tentar de novo'))] };
    }
    const c = cloud.nuvem;
    if (conflito) return { ...base, estado: 'conflito', tom: 'aviso', titulo: t('A nuvem mudou em outro aparelho'), texto: t('Seu envio parou antes de trocar os mods de lá.'), acoes: [act('resolver', t('Resolver'), true)], tirar: !!c };
    if (!c || !c.mods.length) {
      if (!localCount) return { ...base, estado: 'vazio', texto: t('Nenhum mod deste jogo na nuvem.'), tirar: !!c };
      return { ...base, estado: 'so-aqui', titulo: t('Fora da nuvem'), texto: t('Envie para usar estes mods em outro aparelho.'), acoes: [act('enviar', t('Enviar para a nuvem'), true)], tirar: !!c };
    }
    const n = c.mods.length;
    const resumo = c.desteAparelho ? t('{mods} deste aparelho', { mods: nMods(n) }) : t('{mods} de {aparelho}', { mods: nMods(n), aparelho: c.aparelhoNome || t('outro aparelho') });
    const quando = fmtWhen(c.enviadoEm);
    if (!localCount) {
      return { ...base, estado: 'so-nuvem', tom: 'novo', titulo: [resumo, fmtSize(c.bytesDownload || c.bytes)].filter(Boolean).join(' · '),
        texto: quando ? t('Na nuvem desde {quando}.', { quando }) : t('Na nuvem.'), nomes: c.mods.map(m => m.nome), acoes: [act('baixar', t('Baixar e ativar'), true)], tirar: true };
    }
    if (cloud.igual === true && !conferindo) {
      return { ...base, estado: 'igual', tom: 'ok', titulo: t('Igual à nuvem'), texto: [resumo, quando].filter(Boolean).join(' · '), tirar: true };
    }
    // baixar vem primeiro só quando a novidade é de outro aparelho
    const daNuvem = !!cloud.mudouNaNuvem && !c.desteAparelho;
    const acoes = [act('enviar', t('Enviar'), !daNuvem), act('baixar', t('Baixar'), daNuvem)];
    if (conferindo) return { ...base, estado: 'conferindo', titulo: t('Conferindo com a nuvem'), texto: [resumo, quando].filter(Boolean).join(' · '), acoes: cloud.igual === true ? [] : acoes, tirar: true };
    const faltam = c.mods.filter(m => m.noAparelho === false).length;
    const lados = [t('Nuvem: {resumo}.', { resumo }), t('Aqui: {mods}.', { mods: nMods(localCount) })];
    if (cloud.igual === false) {
      lados.push(faltam ? t({ one: '1 da nuvem não está aqui.', other: '{n} da nuvem não estão aqui.' }, { n: faltam }) : t('Muda a lista, a ordem ou o que está ativo.'));
      return { ...base, estado: 'diferente', tom: 'aviso', titulo: t('Diferente da nuvem'), texto: lados.join(' '), acoes, tirar: true };
    }
    return { ...base, estado: 'sem-comparar', titulo: t('Há mods na nuvem'), texto: lados.join(' '), acoes, tirar: true };
  }

  /**
   * Pergunta ao abrir a página do jogo: só quando outro aparelho enviou algo que este ainda não recebeu. Quem respondeu
   * "Agora não" só volta a ser perguntado quando a nuvem mudar. null = não perguntar.
   */
  function offerView(cloud, dispensada = '') {
    const c = cloud && !cloud.erro && !cloud.operacao && !cloud.jogando ? cloud.nuvem : null;
    if (!c || !c.mods.length || c.desteAparelho || !cloud.mudouNaNuvem || cloud.igual === true || (c.revisao && c.revisao === dispensada)) return null;
    const local = Number(cloud.modsLocais) || 0;
    const quando = fmtWhen(c.enviadoEm);
    const aparelho = c.aparelhoNome || t('Outro aparelho');
    const mods = nMods(c.mods.length);
    const faltam = c.mods.filter(m => m.noAparelho === false).length;
    return {
      revisao: c.revisao || '',
      titulo: local ? t('Os mods deste jogo mudaram na sua conta') : t('Baixar os mods deste jogo?'),
      texto: quando ? t('{aparelho} enviou {mods} em {quando}.', { aparelho, mods, quando }) : t('{aparelho} enviou {mods}.', { aparelho, mods }),
      detalhe: [local && faltam ? t({ one: '1 da nuvem não está aqui.', other: '{n} da nuvem não estão aqui.' }, { n: faltam }) : '',
        t('Download de {tamanho}. Cada mod fica ligado ou desligado como lá, e os arquivos originais do jogo ficam guardados.', { tamanho: fmtSize(c.bytesDownload || c.bytes) })].filter(Boolean).join(' '),
      nomes: c.mods.map(m => m.nome)
    };
  }

  function conflictText(conflict) {
    const c = conflict || {};
    if (c.removidoDaNuvem) return t('Outro aparelho tirou os mods deste jogo da nuvem. Enviar agora põe os deste aparelho lá.');
    const quando = fmtWhen(c.enviadoEm);
    const aparelho = c.aparelhoNome || t('Outro aparelho');
    const quem = quando ? t('{aparelho} enviou mods deste jogo em {quando}.', { aparelho, quando }) : t('{aparelho} enviou mods deste jogo.', { aparelho });
    return `${quem} ${t('Substituir troca os da nuvem pelos deste aparelho.')}`;
  }

  /** Aviso curto depois de cada operação. */
  function resultText(kind, r) {
    if (!r) return '';
    if (r.canceled) return t('Cancelado. Nada mudou no jogo.');
    if (kind === 'enviar') return r.semMudanca ? t('A nuvem já estava igual.') : t({ one: '1 mod na nuvem.', other: '{n} mods na nuvem.' }, { n: r.mods });
    if (kind === 'remover') return t('Os mods saíram da nuvem. Os deste aparelho continuam aqui.');
    if (kind === 'baixar') {
      const out = [r.baixados ? t({ one: '1 mod baixado.', other: '{n} mods baixados.' }, { n: r.baixados }) : t('Mods iguais aos da nuvem.')];
      if (r.substituidos) out.push(t({ one: '1 trocado pela versão da nuvem.', other: '{n} trocados pela versão da nuvem.' }, { n: r.substituidos }));
      return out.join(' ');
    }
    const out = [];
    if (r.importados) out.push(t({ one: '1 mod importado.', other: '{n} mods importados.' }, { n: r.importados }));
    if (r.substituidos) out.push(t({ one: '1 atualizado.', other: '{n} atualizados.' }, { n: r.substituidos }));
    if (r.jaExistiam) out.push(t({ one: '1 já estava aqui.', other: '{n} já estavam aqui.' }, { n: r.jaExistiam }));
    if (!out.length) out.push(t('Nenhum mod importado.'));
    if (r.needsGameDir) out.push(t('Escolha a pasta do jogo para ativar.'));
    if (r.erroAtivacao) out.push(t('Ficaram desligados: {erro}', { erro: r.erroAtivacao }));
    return out.join(' ');
  }

  /** Avisos do motor e o que ficou de fora da importação, sem repetir. */
  function resultNotes(r) {
    const skipped = ((r && r.ignorados) || []).map(x => `${x.nome}: ${x.motivo}`);
    return [...new Set([...((r && r.avisos) || []), ...skipped])];
  }

  function profileView(p) {
    const n = p.mods.filter(m => m.tipo !== 'config' && m.tipo !== 'carregador').length;
    return { id: p.id, nome: p.nome, origem: p.gerenciadorNome, suportado: !!p.suportado, resumo: `${p.gerenciadorNome} · ${nMods(n)}`, notas: p.suportado ? p.avisos || [] : [p.motivo].filter(Boolean) };
  }

  const api = { fmtSize, fmtWhen, progressView, cloudView, offerView, conflictText, resultText, resultNotes, profileView };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_MODS_CLOUD_VIEW = api;
})(typeof window !== 'undefined' ? window : globalThis);
