'use strict';
// [FORK] Vários emuladores por plataforma (docs/VARIOS-EMULADORES-PLAN.md). O padrão fica em systems.<id>.emulator e os
// outros em systems.<id>.emulators. A parte pura também é usada pelo main (nome na estante e conferência ao jogar).
(function (root, factory) {
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FORK_EMULADORES = api;
})(typeof window !== 'undefined' ? window : globalThis, root => {
  const t = (k, p) => root.FORK_I18N ? root.FORK_I18N.t(k, p) : String(k).replace(/\{(\w+)\}/g, (m, x) => p && p[x] != null ? p[x] : m);
  const MAX = 12;
  const NOMES = [[/ryujinx|ryubing/, 'Ryujinx'], [/^eden/, 'Eden'], [/citron/, 'Citron'], [/sudachi/, 'Sudachi'], [/suyu/, 'Suyu'], [/yuzu/, 'Yuzu'],
    [/retroarch/, 'RetroArch'], [/pcsx2/, 'PCSX2'], [/dolphin/, 'Dolphin'], [/duckstation/, 'DuckStation'], [/ppsspp/, 'PPSSPP'], [/cemu/, 'Cemu'], [/rpcs3/, 'RPCS3'],
    [/xenia/, 'Xenia'], [/shadps4/, 'shadPS4'], [/azahar/, 'Azahar'], [/lime3ds/, 'Lime3DS'], [/citra/, 'Citra'], [/melonds/, 'melonDS'], [/desmume/, 'DeSmuME'], [/mgba/, 'mGBA'],
    [/xemu/, 'xemu'], [/project64/, 'Project64'], [/flycast/, 'Flycast'], [/redream/, 'Redream']];
  const partes = p => String(p || '').split(/[\\/]/).filter(Boolean);
  const chave = p => String(p || '').trim().replace(/^"(.*)"$/, '$1').replace(/\//g, '\\').toLowerCase();
  const igual = (a, b) => !!chave(a) && chave(a) === chave(b);

  const arquivo = exe => (partes(exe).pop() || '').replace(/\.exe$/i, '');
  const conhecido = exe => { const b = arquivo(exe).toLowerCase(), hit = NOMES.find(([re]) => re.test(b)); return hit ? hit[1] : ''; };
  const nome = exe => conhecido(exe) || arquivo(exe);
  // a pasta que diz qual versão é: "publish", "bin" e parecidas não ajudam, vale a de cima
  function pasta(exe) {
    const p = partes(exe).slice(0, -1);
    while (p.length > 1 && /^(publish|bin|build|release|x64|win-?x64)$/i.test(p[p.length - 1])) p.pop();
    return p[p.length - 1] || '';
  }
  const outros = sc => (sc && Array.isArray(sc.emulators) ? sc.emulators : []).filter(x => typeof x === 'string' && x.trim() && x.length <= 1024).slice(0, MAX - 1);

  // [{ exe, nome, padrao }], o padrão primeiro; dois programas iguais ganham o nome da pasta para não se confundirem
  function lista(sc) {
    const out = [];
    for (const exe of [sc && sc.emulator, ...outros(sc)]) if (typeof exe === 'string' && exe.trim() && !out.some(x => igual(x.exe, exe))) out.push({ exe, nome: nome(exe), padrao: !out.length && exe === sc.emulator });
    const vezes = n => out.filter(x => nome(x.exe) === n).length;
    for (const x of out) if (vezes(nome(x.exe)) > 1) x.nome = `${nome(x.exe)} · ${pasta(x.exe)}`;
    return out;
  }
  // a linha de comando é de cada programa: a do Eden não serve para o Ryujinx. Ao mudar de programa a de antes fica guardada
  // em emuArgs, e o novo usa a dele, ou a normal do console (sem gameArgs, o main completa com ela ao salvar)
  function guarda(sc, l) {
    const de = nome(sc.emulator), para = nome(l[0]);
    if (de && para && de !== para) {
      const args = linhas(sc);
      if (sc.gameArgs) args[de] = sc.gameArgs;
      if (args[para]) sc.gameArgs = args[para]; else delete sc.gameArgs;
      if (Object.keys(args).length) sc.emuArgs = args;
    }
    sc.emulator = l[0] || ''; sc.emulators = l.slice(1, MAX);
  }
  const linhas = sc => Object.fromEntries(Object.entries((sc && sc.emuArgs) || {}).filter(([k, v]) => k !== '__proto__' && typeof v === 'string' && v.length <= 4096).slice(0, 24));
  function adicionar(sc, exe) {
    const l = lista(sc).map(x => x.exe);
    if (!exe || l.length >= MAX || l.some(x => igual(x, exe))) return false;
    guarda(sc, l.concat(exe));
    return true;
  }
  function tornarPadrao(sc, exe) {
    const l = lista(sc).map(x => x.exe), i = l.findIndex(x => igual(x, exe));
    if (i < 0) return false;
    guarda(sc, [l[i], ...l.filter((x, j) => j !== i)]);
    return true;
  }
  function tirar(sc, exe) {
    const l = lista(sc).map(x => x.exe), resto = l.filter(x => !igual(x, exe));
    if (resto.length === l.length || !resto.length) return false; // o último fica: sem ele a plataforma não abre nada
    guarda(sc, resto);
    return true;
  }
  // o mesmo lugar na lista com outro programa (uma versão nova, por exemplo)
  function trocar(sc, de, por) {
    const l = lista(sc).map(x => x.exe), i = l.findIndex(x => igual(x, de));
    if (i < 0 || !por || l.some(x => igual(x, por))) return false;
    l[i] = por; guarda(sc, l);
    return true;
  }
  // o emulador pedido, só se ele for desta plataforma (o caminho vem da tela)
  const daPlataforma = (sc, exe) => { const x = typeof exe === 'string' && lista(sc).find(y => igual(y.exe, exe)); return x ? x.exe : ''; };

  // o que a setinha do Jogar mostra: vazio com um emulador só (Switch 2 tem a escolha dele)
  function escolhas(cfg, game, shelf) {
    const g = game || {}, id = String((shelf && shelf.id) || '');
    if (g.kind !== 'rom' || g.installed === false || !id || id === 'sw2') return [];
    const l = lista(((cfg && cfg.systems) || {})[id]);
    return l.length > 1 ? l : [];
  }
  // o ícone do próprio programa, que o main tira do .exe; sem ele (ou enquanto não chega), um controle no lugar
  const VAZIO = '<svg class="fk-emu-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="7" width="19" height="10.5" rx="5"/><path d="M7.5 10.6v3.2M5.9 12.2h3.2M15.6 11h.01M18 13.4h.01"/></svg>';
  const img = url => `<img class="fk-emu-ico" src="${root.FORK_ESC(url)}" alt="" draggable="false">`;
  const novos = {}; // os que a conferência das Configurações trouxe antes de a biblioteca atualizar
  function icone(exe) {
    const br = root.BS_FORK_BRIDGE, k = chave(exe);
    if (!k) return VAZIO;
    for (const s of (br && br.getShelves && br.getShelves()) || []) {
      const url = s && ((s.emulatorIcon && igual(s.emulator, exe) && s.emulatorIcon) || (s.emuIcons && s.emuIcons[k]));
      if (url) return img(url);
    }
    return novos[k] ? img(novos[k]) : VAZIO;
  }
  // tela de início do jogo: troca o ícone só quando o emulador muda
  function pintar(el, exe) { const h = exe ? icone(exe) : ''; if (el._emu !== h) { el._emu = h; el.dataset.exe = exe; el.innerHTML = h; } }
  const rotulo = x => t('Jogar com {emu}', { emu: x.nome });
  const perguntar = (cfg, game, shelf) => root.FORK_CONFIRM.pick({
    title: t('Jogar com qual emulador?'), item: game.title,
    options: escolhas(cfg, game, shelf).map(x => ({ id: x, ico: icone(x.exe), label: x.nome, sub: x.padrao ? t('Padrão') : '' }))
  });

  // Configurações: a mesma janela nos dois modos. env: { nome, sc(), pick(), salvar() }, com sc() relido a cada passo: a biblioteca troca a configuração quando atualiza → texto do aviso ('' = nada mudou)
  async function gerir(env) {
    const P = root.FORK_CONFIRM, NOVO = {};
    const x = await P.pick({
      title: t('Emuladores de {console}', { console: env.nome }), text: t('O padrão abre quando você aperta Jogar. Os outros ficam na setinha ao lado.'),
      options: lista(env.sc()).map(e => ({ id: e, ico: icone(e.exe), label: e.nome, sub: e.padrao ? t('Padrão') : e.nome.includes(' · ') ? '' : pasta(e.exe) })).concat({ id: NOVO, label: t('Adicionar emulador') })
    });
    if (!x) return '';
    if (x === NOVO) {
      const exe = await env.pick();
      if (!exe) return '';
      if (!adicionar(env.sc(), exe)) return t('Este emulador já está na lista.');
      await env.salvar();
      return t('{emu} adicionado.', { emu: nome(exe) });
    }
    const act = await P.pick({ title: x.nome, ico: icone(x.exe), text: x.exe, options: [...(x.padrao ? [] : [{ id: 'padrao', label: t('Usar como padrão') }]), { id: 'trocar', label: t('Escolher outro programa') },
      ...(lista(env.sc()).length < 2 ? [] : [{ id: 'tirar', label: t('Tirar da lista'), sub: t('Não apaga nada do disco') }])] });
    if (act === 'trocar') {
      const exe = await env.pick();
      if (!exe) return '';
      if (!trocar(env.sc(), x.exe, exe)) return t('Este emulador já está na lista.');
      await env.salvar();
      return t('Emulador salvo.');
    }
    if (!act || !(act === 'padrao' ? tornarPadrao(env.sc(), x.exe) : tirar(env.sc(), x.exe))) return '';
    await env.salvar();
    return act === 'padrao' ? t('{emu} agora é o padrão.', { emu: x.nome }) : t('{emu} saiu da lista.', { emu: x.nome });
  }

  // a tela de Configurações de cada modo passa as funções dela
  function gerirTela(id, e) {
    const s = e.lista().find(x => x.id === id);
    return s ? gerir({ nome: s.name, sc: () => (e.cfg().systems || {})[id] || s.c, pick: () => e.pickPath('file', t('Escolha o programa do emulador')), salvar: async () => {
      await e.salvar(); e.rescan();
      const f = root.boxshelf && root.boxshelf.fork;
      if (f && f.emuValidate) { try { const v = e.snap().emuVal = await f.emuValidate(); Object.assign(novos, v && v[id] && v[id].emuIcons); } catch (err) { console.warn('[fork:emuladores] conferência:', err && err.message); } }
    } }) : '';
  }
  const selo = exe => (exe ? `<span class="fk-emu-icos">${icone(exe)}</span>` : '');
  // Configurações do Console: a linha "Emuladores" de uma plataforma, com o ícone de cada um
  const linha = s => ({ id: `emus:${s.id}`, cfg: 'systems.emulators', type: 'action', emblem: `<span class="fk-emu-icos">${lista(s.c).slice(0, 3).map(x => icone(x.exe)).join('') || VAZIO}</span>`, title: t('Emuladores'),
    sub: lista(s.c).map(x => x.padrao ? `${x.nome} (${t('Padrão')})` : x.nome).join(' · ') || t('Nenhum ainda'), btn: t('Gerenciar') });
  // Configurações do Desktop: "+1" ao lado do nome do padrão
  const mais = s => { const n = s.id === 'sw2' ? 0 : lista(s.c).length - 1; return n > 0 ? `<span class="fk-emu-more">+${n}</span>` : ''; };

  return { chave, linhas, icone, pintar, gerirTela, selo, linha, mais, nome, conhecido, lista, adicionar, tornarPadrao, tirar, trocar, daPlataforma, escolhas, rotulo, perguntar, gerir };
});
