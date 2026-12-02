# Logo novo e abertura fluida · decisões e plano

Iniciativa: redesenhar o símbolo do Orbitals Game como vetor mestre (evolução da Constelação Aurora)
e refazer a abertura como **uma peça contínua** com o próprio logo, sem troca de imagem no meio.

Decisões fechadas com o dono em 02/12/2026.
Branch da iniciativa: `feat/logo-intro`, em worktree própria. O checkout principal fica em
`feat/resumo-sessao`, com trabalho não commitado, e não deve ser trocado.

---

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Conceito: refinar o mesmo símbolo.** Continuam os 4 botões (turquesa, creme, lavanda, coral) e o anel orbital. Redesenho limpo, com proporções e espaçamentos corrigidos. O D-pad fica integrado ao anel ou sai; quem decide é o dono, olhando as variantes no protótipo. | Dono |
| D2 | **Acabamento: vetor com volume suave.** Um SVG mestre (`constelacao-aurora.svg`, gerado de `mark.js`) com gradientes leves e brilho sutil. Precisa ficar nítido de 16 px a 4K. Ele vira a fonte única de onde saem o PNG, o ICO e as peças da abertura. Os arquivos mantêm o nome `constelacao-aurora.*`; a arte antiga fica no histórico do git (provisório, ver fatia 1). | Dono |
| D3 | **Abertura: uma peça contínua.** O próprio logo se monta: o anel traça, os botões entram com mola e se encaixam, um brilho atravessa e o nome aparece. Não há crossfade de SVG para PNG. O que aparece no fim da abertura é exatamente o logo parado. | Dono |
| D4 | **Duração de ~3 s, sempre pulável** com qualquer botão ou tecla (F11 e F12 não contam). Precisa de um gancho `// [FORK]` mínimo em `renderer/app.js`: o limite de 2200 ms depois do play (linha ~4762) e a trava de 5000 ms do boot (linha ~4732) passam a ler um valor do fork (`window.ORBITALS_INTRO.maxMs`, com o valor do upstream como padrão). | Dono |
| D5 | **Usar os 3 s para carregar por baixo.** O tempo da abertura serve para adiantar trabalho do boot (pré-aquecer telas do Console, dados da Home). Para isso não travar a animação, ver D6. A lista do que adiantar é levantada na fatia 3, medida com a `orcamento-performance`. | Dono |
| D6 | **Animação imune ao main thread ocupado.** Cada peça do logo é um `<div>` com o próprio SVG dentro, e só se anima `transform` e `opacity` desses divs via WAAPI, que rodam no compositor. Não se anima atributo SVG (`stroke-dashoffset`, `r`, `cx`) nem `clip-path` durante o boot pesado. O traço do anel é feito com uma máscara que gira (transform), não com dasharray. | Técnico (D5 depende disso) |
| D7 | **Alcance: abertura, marca do topo (46 px) e ícone do app** (`.ico`/`.png` em `main.js` e `package.json`, atalho e instalador). O app Android fica fora desta iniciativa. | Dono |
| D8 | **Wordmark refinado de leve:** a fonte continua Mona Sans. Ajustar peso, espaçamento e alinhamento óptico com o símbolo novo. "Game" continua como linha secundária. | Dono |
| D9 | **Protótipo antes do app.** Primeiro um HTML local em `dev-data/prototipo-logo/index.html` (ignorado pelo git), com as variantes do logo, a abertura com controle de velocidade e o modo "main thread ocupado". Nenhum código de produto sem o dono aprovar o logo e o timing. | Dono |
| D10 | **Fallbacks continuam como estão:** com `perf-low`, `perf-handheld`, `reduce-motion` ou `prefers-reduced-motion`, a abertura mostra o logo parado com fade de 120 ms. O contrato `window.__splash` / `ORBITALS_INTRO.start()` não muda. | Contrato atual |
| D11 | **Variante escolhida: A** (D-pad no vão do anel). As variantes B e C ficam só no protótipo. | Dono, 02/12 |

---

## Fatias

| Fatia | Escopo | Arquivos | Par |
| --- | --- | --- | --- |
| 0 | **Protótipo:** 2 ou 3 variantes do símbolo (com D-pad, sem D-pad, D-pad no anel), testadas em 16/46/256 px em fundo escuro e claro, mais a abertura de 3 s com slider de velocidade e botão "simular boot pesado". | `dev-data/prototipo-logo/` (fora do git) | A |
| 1 | **Logo mestre e ícones:** `constelacao-aurora.svg` gerado de `mark.js`; gerar PNG 1024 e ICO multi-tamanho (16–256) por script; trocar a marca do topo (`brand.js`/`brand.css`) e o ícone em `main.js`/`package.json`; ajustar o teste em `theme-console.test.js`. | `renderer/fork/brand/*`, `main.js` (só o caminho do ícone), `package.json`, `scripts/fork/` (gerador) | A |
| 2 | **Abertura nova:** reescrever a coreografia de `intro.js` e `brand.css` em camadas de div (D6), com 3 s, pulo e saída espacial para a Home. | `renderer/fork/brand/intro.js`, `brand.css` | B |
| 3 | **Gancho dos 3 s e carga por baixo:** gancho `[FORK]` em `app.js` (D4); escolher e medir o que adiantar durante a abertura (D5); `orcamento-performance` antes e depois; `nao-regressao` no tema Console. | `renderer/app.js` (gancho), módulo do fork que adianta a carga | B |

---

## Fatos levantados no código

- **Abertura atual (`renderer/fork/brand/intro.js`)**: desenha uma aproximação SVG do logo (elipse
  `rx82 ry42` girada em −34°, D-pad e 4 círculos) e, entre 840 e 1280 ms, faz crossfade para
  `constelacao-aurora.png`. As formas e posições do SVG e do PNG não coincidem (o anel do PNG é um arco
  aberto e os botões estão em outra escala), e é essa troca que dá o "salto" visível. Anima
  `stroke-dashoffset` e `clip-path`, que rodam no main thread.
- **Handshake (`renderer/app.js:4742-4765`)**: `revealShelf()` espera
  `max(150, 600 − tempo desde SPLASH_T0)` ms, manda `{play:true}` e força o `reveal` 2200 ms depois.
  Uma trava global (`app.js:4732`) tira o splash aos 5000 ms do boot. O splash sai com a classe
  `.out` e é removido 900 ms depois.
- **Usos do logo**: `brand.js` (marca de 46 px via `ORBITALS_BRAND.mark()`), `intro.js`,
  `main.js:378/2431/2465` (ícone da janela e do atalho, `.ico`) e `package.json:37/41` (instalador).
  O teste `tests/fork/theme-console.test.js:692` exige `constelacao-aurora.ico` no `main.js`. Se o
  arquivo for renomeado, o teste precisa mudar junto.
- **Paleta**: fundo `#090c14`, creme `#f5f2ee`, turquesa `#35d4b0`, lavanda `#8b7bef`, coral
  `#f16d83`, secundário `#b2becd`.
- **Plano anterior**: `docs/ANIMACOES-BOOT-LAUNCH-PLAN.md` (v1.8.4) criou a abertura atual. Esta
  iniciativa substitui a D1 de lá. As D2 (pulável), D6 (som) e D7 (fallbacks) continuam valendo.

---

## Ambiente de teste

1. **Fatia 0:** abrir `dev-data/prototipo-logo/index.html` no navegador, em F11, a 1920×1080 e a
   1366×768.
2. **Fatias 1–3:** worktree `feat/logo-intro`, rodando `dev-tema.bat` (dados isolados em `dev-data\`)
   no tema Console. Testes do fork mais `nao-regressao` e `orcamento-performance` antes de cada commit.

---

## Fatia 0 · protótipo (pronto, aguardando o dono)

- **Arquivos:** `dev-data/prototipo-logo/index.html` e `mark.js` (o gerador geométrico das 3
  variantes). Para servir, a configuração `prototipo-logo` em `.claude/launch.json` sobe
  `python -m http.server 8765` na raiz do repositório. Abrir
  `http://localhost:8765/dev-data/prototipo-logo/index.html`.
- **Variantes:** A, D-pad no vão do anel (a recomendada); B, sem D-pad; C, planeta com a órbita
  fechada passando na frente.
- **Coreografia (ms):** estrelas convergem de 0 a 1100; o anel gira de −150° até encaixar entre
  160 e 1310; a placa aparece em 560; os botões entram pela órbita com mola (`linear()`) a partir de
  640, com 115 ms entre um e outro; o D-pad entra em 1150; pulso, halo e brilho de 1700 a 2620; a
  marca desliza e o nome aparece letra a letra de 1940 a 2900; a saída para a Home vai de 3000 a 3520.
- **Mudança na D6:** o anel não é mais "traçado por máscara". Ele **gira e encaixa** (só
  `transform`), o que dispensa máscara animada e casa com a ideia de órbita.
- **Conferido:** a linha do tempo foi checada numericamente quadro a quadro e o último quadro bate
  com o logo parado; com o boot pesado ligado não aparece erro no console. Não foi conferido: a
  fluidez a olho na TV, que fica com o dono.

## Fatia 1 · logo mestre e ícones (commit 6a12ec0)

- **`renderer/fork/brand/mark.js` (novo):** é o gerador da variante A, a única que entrou. Funciona
  no navegador (`window.ORBITALS_MARK`) e no Node (`module.exports`). Por enquanto só o script e os
  testes usam; a fatia 2 carrega ele no `index.html`.
- **`scripts/fork/gerar-logo.js` (novo):** roda no Electron
  (`.\node_modules\electron\dist\electron.exe scripts\fork\gerar-logo.js`, sem
  `ELECTRON_RUN_AS_NODE`). Grava o `constelacao-aurora.svg` (mestre), o `.png` de 1024 e o `.ico`
  (16 a 256; de 32 px para baixo, versão chapada). Substitui o `scripts/generate-brand-icon.py`,
  que foi removido.
- **Os nomes dos arquivos continuam `constelacao-aurora.*`** (provisório, o dono confirma): o logo
  novo é a mesma identidade Constelação Aurora, e manter o nome evita mexer em `main.js`,
  `package.json` e no teste. A arte antiga continua no histórico do git.
- **Fundo transparente** no PNG e no ICO (provisório): o PNG antigo tinha fundo escuro chapado.
- **`brand.js`:** a marca do topo passa a usar o `.svg`. **`brand.css`:** o nome vai para o peso
  600 (a `padrao-visual` proíbe acima de 600; antes era 700), com `font-stretch: 104%` e
  `letter-spacing: -.03em`.
- **Testes:** 2 casos novos em `brand.test.js` (geometria, versão chapada, ids únicos e "svg
  commitado igual ao gerador"). O `checar.mjs --tela` passou inteiro: 311/313 com as 2 falhas
  conhecidas; roteiro com 34 casos, 0 falha nova (`pad-prateleira-guia` instável, passou ao repetir).
- **Efeito colateral até a fatia 2:** a abertura antiga ainda faz o crossfade da aproximação SVG
  para `symbolUrl`, que agora é o logo novo. A troca fica com formas diferentes até a fatia 2
  substituir a coreografia. Por isso as fatias 1 e 2 são testadas juntas (par A/B).

## Atenção para a fatia 3

A iniciativa `feat/boot-fluidez` (`.claude/worktrees/boot-fluidez`, `docs/BOOT-FLUIDEZ-PLAN.md`)
está mudando a ordem do boot (estágios e "Quem vai jogar?" pelo cache). Os 3 s da abertura e a carga
por baixo (D4/D5) precisam ser combinados com ela antes de mexer no `app.js`.

## Fatia 2 · abertura nova (feita, sem commit)

- **`intro.js` reescrito:** monta o símbolo com as camadas de `ORBITALS_MARK.pieces()` e anima
  só `transform`/`opacity` (WAAPI), com a coreografia da fatia 0 (letras do nome a cada 30 ms). Termina aos 3000 ms; o upstream
  tira o splash com a transição `.out`. Se o `mark.js` não carregar, mostra o `.svg` estático com um
  fade. O contrato `window.__splash`, o pulo por tecla e os fallbacks continuam iguais.
- **Gancho dos 3 s (D4) já entrou nesta fatia,** para o par 1+2 ser testável: em `renderer/app.js`,
  dois trechos inline `/*[FORK]*/` leem `ORBITALS_INTRO.maxMs` (3300, no lugar de 2200) e
  `ORBITALS_INTRO.safetyMs` (8000, no lugar de 5000). O `index.html` carrega `fork/brand/mark.js`
  antes do `intro.js`.
- **Som:** os tempos do `motion-sound.js` (`playBoot`) foram ressincronizados com a entrada dos
  botões e o encaixe.
- **Medido:** no harness `dev-data/intro-harness.html` (fora do git), a Home aparece em 3640 ms com
  0,6 s de espera do app, e em 3686 ms com o main thread bloqueado 70 de cada 90 ms; sem erro no
  console. `checar.mjs --tela`: tudo ok (312/314, roteiro sem falha nova). `medir.mjs --so boot`:
  1ª pintura 1091 ms (teto 1900), scripts do renderer 45 ms, `main.js` 244 ms.
  `filhos_sync_maior_ms` deu 120,8 ms (base 82,7), mas mede chamadas síncronas do processo principal,
  que esta fatia não toca.
- **Revisor (fork-code-reviewer):** corrigido o fallback sem `mark.js`, que ficava invisível;
  a última letra agora termina dentro dos 3000 ms; os `<defs>` saem uma vez só num `<svg>` oculto
  (sem ids repetidos); o `will-change` desliga no fim. A trava de 8 s em vez de 5 s, no pior caso de
  boot travado, fica para o dono confirmar.
- **Não testado:** a fluidez a olho na TV e o som na sala.

## Fatia 3 · fechada sem código (02/12)

- **O que já acontece nos 3 s:** o `FORK_HUB.preloadConsole()` (app.js:4789) já carrega o tema
  Console durante a abertura. O ganho que sobra é montar o Console ou o "Quem vai jogar?" atrás do
  splash, o que mexe na ordem do boot, terreno da `feat/boot-fluidez`.
- **Passado para a boot-fluidez:** a nota foi acrescentada ao fim de `docs/BOOT-FLUIDEZ-PLAN.md`,
  no worktree dela, a pedido do dono. Ela cobre a duração, os ganchos, a janela [play, play+3000], o
  main thread ocupado e o controle que não pula a abertura.
- **Lacuna conhecida:** o controle não pula a abertura, só teclado e clique, como já era antes.

## Próximo passo

Esta frente entra na release 1.18.0 junto com a `feat/pagina-jogo-desktop`.
