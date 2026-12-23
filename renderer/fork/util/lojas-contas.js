'use strict';
// [FORK] Contas das lojas de PC na tela (IMPORTAR-LOJAS-PLAN D6, D7, D12, D13): o que cada linha diz e o que cada botão
// faz. As Configurações dos dois modos e o onboarding desenham a linha do seu jeito com os mesmos textos daqui.
// A tela nunca vê senha nem token: Entrar pede ao processo principal que abra a página da própria loja.
(function (root) {
  const t = (k, p) => (root.FORK_I18N ? root.FORK_I18N.t(k, p) : String(k && typeof k === 'object' ? (p && +p.n === 1 ? k.one : k.other) : k).replace(/\{(\w+)\}/g, (m, x) => (p && p[x] != null ? p[x] : m)));
  const STORES = [['epic', 'Epic Games'], ['gog', 'GOG']];
  const nome = id => (STORES.find(s => s[0] === id) || [])[1] || '';
  const has = id => STORES.some(s => s[0] === id);

  function quando(ms) {
    if (!ms) return '';
    const d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(ms).setHours(0, 0, 0, 0)) / 86400000);
    return d <= 0 ? t('atualizada hoje') : d === 1 ? t('atualizada ontem') : t('atualizada há {n} dias', { n: d });
  }

  // st: resposta de lojasState(). → { name, sub, act, btn, sair, warn, busy }
  function view(st, id) {
    const s = (st && st.stores && st.stores[id]) || {};
    const out = { id, name: nome(id), sair: !!s.connected, warn: false, busy: !!s.busy };
    if (s.busy === 'login') return { ...out, act: 'entrar', btn: t('Entrando…'), sub: t('Termine o login na janela da {loja}', { loja: out.name }) };
    if (!s.connected) return { ...out, act: 'entrar', btn: t('Entrar'), sub: t('Entre para ver também o que você não instalou') };
    if (s.expired) return { ...out, act: 'entrar', btn: t('Entrar de novo'), warn: true, sub: t('A sessão venceu. A Biblioteca mostra a última lista.') };
    const partes = [s.user, t({ one: '1 jogo na conta', other: '{n} jogos na conta' }, { n: s.count || 0 }), s.error ? t('não deu para atualizar agora') : quando(s.fetchedAt)];
    return { ...out, act: 'atualizar', btn: s.busy ? t('Atualizando…') : t('Atualizar'), warn: !!s.error, sub: partes.filter(Boolean).join(' · ') };
  }

  function falha(code, loja) {
    const M = {
      cancelado: '', 'sem-conta': '',
      ocupado: t('Já tem uma janela de login aberta.'),
      'sem-cifra': t('O Windows não deixou guardar a conta com segurança, então o login não foi aberto.'),
      recusado: t('A {loja} não aceitou o login. Tente de novo.', { loja }),
      expirou: t('A sessão da {loja} venceu. Entre de novo.', { loja }),
      'sem-app': t('Para instalar, primeiro coloque o programa da {loja} neste PC.', { loja }),
      jogo: t('Este jogo não está mais na lista da sua conta. Atualize a loja em Configurações.')
    };
    return code in M ? M[code] : t('Não deu para falar com a {loja}. Confira a internet e tente de novo.', { loja });
  }

  // act: entrar | atualizar | sair. Devolve a mensagem para a linha de status ('' = nada a dizer).
  async function run(fork, act, id) {
    if (!fork || !fork.lojasLogin || !has(id)) return '';
    const loja = nome(id);
    if (act === 'sair') {
      const sim = root.FORK_CONFIRM && await root.FORK_CONFIRM.ask({ title: t('Desconectar a {loja}?', { loja }), action: t('Desconectar'), text: t('Os jogos não instalados dela saem da Biblioteca. O que está instalado continua.') });
      if (!sim) return '';
      await fork.lojasLogout(id);
      return t('{loja} desconectada.', { loja });
    }
    const r = await (act === 'entrar' ? fork.lojasLogin(id) : fork.lojasRefresh(id)) || {};
    if (!r.ok) return falha(r.code, loja);
    if (r.lista === false) return t('{loja} conectada, mas a lista de jogos não veio. Use Atualizar daqui a pouco.', { loja });
    return t({ one: '{loja}: 1 jogo na conta.', other: '{loja}: {n} jogos na conta.' }, { loja, n: r.count || 0 });
  }

  // Passo Jogos de PC do onboarding: a linha de cada loja (ligar e desligar) e a conta, opcional, dá para pular
  let contas = null;
  const conta = id => (contas && has(id) ? view(contas, id) : null);
  const passo = {
    async load(fork) { contas = fork && fork.lojasState ? await fork.lojasState() : null; },
    linha([id, label], on, esc, fx) {
      const v = conta(id);
      const st = id === 'steam' ? `<div class="st${on.steamPath ? ' ok' : ''}">${on.steamPath ? t('Encontrada em {p}', { p: esc(on.steamPath) }) : t('Não encontrada neste PC')}</div>`
        : v ? `<div class="st wrap${v.warn ? ' err' : v.sair ? ' ok' : ''}">${esc(v.sair ? v.sub : t('Entre na conta para ver também o que você não instalou (opcional)'))}</div>` : '';
      const btn = v ? `<div class="acts"><button type="button" class="fko-btn" data-conta="${v.act}:${id}" aria-label="${esc(v.btn + ' · ' + v.name)}" ${fx('onb-stores', 'onb-lc-' + id, 'ok:' + v.btn)}>${esc(v.btn)}</button></div>` : '<span></span>';
      return `<li><button type="button" class="fko-tg" role="switch" aria-checked="${!!on[id]}" aria-label="${esc(label)}" data-store="${id}" ${fx('onb-stores', 'onb-st-' + id, t('ok:Ligar ou desligar'))}></button>
            <div style="min-width:0"><div class="nm">${esc(label)}</div>${st}</div>${btn}</li>`;
    },
    wire(back, { fork, run: fazer, say, show }) {
      back.querySelectorAll('[data-conta]').forEach(b => b.addEventListener('click', () => fazer(async () => {
        const [act, id] = b.getAttribute('data-conta').split(':');
        say(act === 'entrar' ? t('Termine o login na janela que abriu.') : '');
        const msg = await run(fork, act, id);
        await passo.load(fork);
        await show('pc');
        say(msg);
      })));
    }
  };

  root.FORK_LOJAS_CONTAS = { STORES, has, view, falha, run, passo };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.FORK_LOJAS_CONTAS;
})(typeof window !== 'undefined' ? window : globalThis);
