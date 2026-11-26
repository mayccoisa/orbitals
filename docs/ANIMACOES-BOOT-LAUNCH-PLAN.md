# Animações de Abertura (Boot) e Carregamento de Jogo (Launch) · decisões e plano

Iniciativa: elevar a abertura do Orbitals Game (splash/boot) e a tela de carregamento de jogo do Tema Console para um padrão cinematográfico de console, ancorado na identidade **Constelação Aurora** e com 60 fps estáveis em TV e handheld.

Protótipo interativo local: `dev-data/prototipo-animacoes/index.html` (abre direto no navegador, sem tocar nos dados reais).
Decisões fechadas com o dono em 26/11/2026.

---

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Abertura (Boot) · estilo Vetorial + Tátil (Constelação Aurora viva):** D-Pad acende → anel orbital turquesa traça em arco → 4 botões entram em trajetória curva com *stagger* e encaixe tátil no símbolo 3D (`constelacao-aurora.png`) → wordmark `Orbitals Game` revela por máscara → transição espacial para a Home (`scale-up + fade` do splash enquanto a Home entra de trás). | Recomendação aprovada pelo dono |
| D2 | **Duração e re-playability do Boot:** duração total entre **1,9 s e 2,2 s**, sempre **pulável** com qualquer botão do controle ou tecla (mantendo o contrato `window.ORBITALS_INTRO` / `window.__splash` do upstream). Sem barra de progresso, versão ou texto técnico no boot. | Recomendação aprovada pelo dono |
| D3 | **Launch de jogo · sóbrio Console + assinatura orbital discreta:** preserva 100% os tokens do Tema Console (`#0d0e11`, `#17191e`, `#f3efe8`, `--fkc-*`, pesos `400/500/600` do `guia.md`), adicionando um micro-ícone orbital monocromático no status, coreografia de entrada em cascata, *Ken Burns* lento no backdrop, *sheen* único na capa 3:4 e saída "Portal para o Jogo" ao atingir `ready`. | Recomendação aprovada pelo dono |
| D4 | **Nunca atrasar a abertura do jogo:** se a janela do jogo ficar pronta (`ready`) antes do fim de qualquer animação de entrada, o palco interrompe e executa a saída imediatamente. | Regra de produto / motion |
| D5 | **DOM persistente no Launch:** refatorar `console-launch.js` para montar o palco uma única vez por sessão de launch e atualizar apenas os nós dinâmicos (texto, `%`, `transform: scaleX()` da barra, estado das 3 etapas), eliminando a reescrita de `innerHTML` que hoje reinicia animações CSS a cada atualização de status. | Achado técnico no código |
| D6 | **Som sutil e desligável:** *chime* curto sincronizado no boot (ignição + 4 notas sutis no encaixe dos botões + acorde final) e *whoosh/lock* discreto ao lançar o jogo. Respeita o volume/mute do app e possui opção para desligar nas configurações. | Recomendação aprovada pelo dono |
| D7 | **Performance e acessibilidade obrigatórias:** animar apenas propriedades de compositor (`transform`, `opacity`, `clip-path`/SVG `stroke-dashoffset`), zero animação de `blur` em tela cheia e zero animação de `width`. Em `body.perf-low`, `body.perf-handheld`, `body.reduce-motion` e `prefers-reduced-motion: reduce`, desliga *Ken Burns*, *sheen*, órbitas e substitui por crossfade limpo de 120 ms. | `guia.md` e `orcamento-performance` |
| D8 | **Validação em protótipo antes do app:** o dono valida timing, curvas, sensação de console e som em `dev-data/prototipo-animacoes/index.html` antes de iniciarmos as fatias de implementação na branch da iniciativa. | Recomendação aprovada pelo dono |

---

## Ordem das fatias (após aprovação do protótipo)

| Fatia | Escopo | Arquivos tocados | Par de teste |
| --- | --- | --- | --- |
| 1 | **Boot Constelação Aurora:** nova coreografia vetorial + tátil em `intro.js` e `brand.css`, pulo por controle/teclado, transição espacial de saída para a Home e fallbacks de performance/reduce-motion. | `renderer/fork/brand/intro.js`, `renderer/fork/brand/brand.css` | A |
| 2 | **Refatoração e Motion do Game Launch:** DOM persistente em `console-launch.js`, barra por `scaleX`, entrada em cascata, micro-ícone orbital, *Ken Burns*, *sheen* único na capa, saída "Portal para o Jogo" e estado de erro limpo. | `renderer/fork/theme/console-launch.js`, `renderer/fork/theme/console-launch.css` | A |
| 3 | **Sound Design (Boot + Launch):** sintetizador leve via Web Audio API (ou `.wav` dedicado em `renderer/fork/brand/sounds/`) sincronizado com os keyframes, respeitando mute/volume e opção de configuração. | `renderer/fork/brand/intro-sound.js` (novo), `intro.js`, `console-launch.js`, configurações | B |
| 4 | **Regressão visual, orçamento de performance e teste em TV (1080p e 768p):** validar `perf-low`, `perf-handheld`, `reduce-motion`, cancelamento com `B`/`Esc`, erro de emulador e retorno pós-jogo (`#app.returning`). | `scripts/regressao/`, testes em `tests/fork/` | B |

---

## Fatos levantados no código

- **Handshake do Boot (`renderer/splash-start.js` e `renderer/fork/brand/intro.js`):** o upstream dispara `window.ORBITALS_INTRO.start()` antes do primeiro paint e envia `{ play: true }` em `window.__splash.worker.postMessage` quando a biblioteca está pronta, aguardando `adapter.onDone` (com fail-safe de 4500 ms). A nova intro manterá 100% esse contrato sem mexer no upstream.
- **Paleta Constelação Aurora (`renderer/fork/brand/brand.css`):** fundo `#090c14`, creme `#f5f2ee`, turquesa `#35d4b0`, lavanda `#8b7bef`, coral `#f16d83`, secundário `#b2becd`. Arte fonte preservada em `renderer/fork/brand/constelacao-aurora.png`.
- **Re-render do Launch (`renderer/fork/theme/console-launch.js`):** `renderStage()` hoje executa `el.innerHTML = ...` a cada evento `onLaunchStatus` / `MutationObserver` / timer. Isso precisa ser separado em `mountStage()` (uma vez ao abrir o launch) e `patchStage()` (atualização cirúrgica dos nós) na Fatia 2.
- **Barra de progresso (`renderer/fork/theme/console-launch.css`):** `.fkcl-bar-fill` hoje usa `transition: width .42s ...`. Trocar para `transform: scaleX(var(--pct))` com `transform-origin: left center` elimina layout thrashing durante a inicialização pesada de emuladores.

---

## Ambiente de teste

1. **Etapa atual (protótipo):** abrir `dev-data/prototipo-animacoes/index.html` no navegador (de preferência em tela cheia `F11`) para validar:
   - Abertura (Boot) com e sem som, pulo por tecla e entrega para a Home;
   - Carregamento de jogo nos cenários Rápido (~1,8 s), Normal (~4,8 s), Demorado (~10 s) e Erro;
   - Comportamento em `1920×1080`, `1366×768`, `perf-low` e `reduce-motion`.
2. **Etapa de implementação (Fatias 1–4):** criar branch dedicada (ex.: `feat/animacoes-boot-launch`) e validar com `dev-tema.bat` (dados isolados em `dev-data\`), rodando testes e `nao-regressao` antes de qualquer commit.

---

## Próximo passo

Implementação concluída e validada nos testes automatizados (`29/29` passando em `brand.test.js`, `theme-console.test.js`, `wiring.test.js` e `input.test.js`), consolidada na release **v1.8.4**. Pendência de validação manual: teste com controle físico na TV da sala.
