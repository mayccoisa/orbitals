# AGENTS.md — regras para IAs trabalhando neste fork do Boxshelf

Leia este arquivo **antes de qualquer mudança**. Ele vale para qualquer assistente de código
(Claude Code, Codex, Cursor, Gemini, Antigravity…).

## O projeto
- App Electron (main process em `main.js` + `main/`, telas em `renderer/`, pontes em `preload*.js`).
- Este é um **fork**: o código original (upstream) continua recebendo atualizações. Todo código
  novo do fork mora em `main/fork/` e `renderer/fork/`. Nos arquivos do upstream, só ganchos mínimos
  marcados com `// [FORK]`.
- O app roda numa TV com controle: travar a janela por 1 segundo já é um bug visível.

## Skills obrigatórias (leia a que se aplica antes de codar)
| Quando | Skill |
|---|---|
| Qualquer mudança | `.claude/skills/fork-conventions/SKILL.md` |
| **ROG Ally: M1, M2, volume, modo dos analógicos, atalho do Guia, boot console, abrir e fechar o Guia, ou gerar qualquer versão** | **`.claude/skills/ally-botoes/SKILL.md` (área mais sensível do app)** |
| Código no main process, disco, IPC, varreduras, listas grandes | `.claude/skills/electron-performance/SKILL.md` |
| Handler IPC, caminhos vindos da tela, `shell.*`, CSP, rede | `.claude/skills/ipc-security/SKILL.md` |
| Mover, excluir, restaurar, sobrescrever arquivos do usuário | `.claude/skills/safe-file-operations/SKILL.md` |
| Criar/editar modal, overlay, popup, lightbox, editor, ou qualquer input de controle/teclado | `.claude/skills/modal-input-isolation/SKILL.md` |
| Tela, componente, CSS, tipografia, ícones ou texto visível | `guia.md` e `.claude/skills/padrao-visual/SKILL.md` |
| Criar, gerar ou revisar capas e coleções da Biblioteca | `.claude/skills/capas-colecoes/SKILL.md` |
| Modelagem do console, embalagem e mídia, animação de inserção e passagem ao emulador | `.claude/skills/abertura-console-3d/SKILL.md` |
| Tela ou navegação do modo Console (tela cheia) ou Desktop | `.claude/skills/modos-de-interface/SKILL.md` |
| Aviso, toast, selo ou central de notificações | `.claude/skills/notificacoes/SKILL.md` |
| Mudança em `main.js`, `main/`, `renderer/`, CSS ou lista de jogos | `.claude/skills/orcamento-performance/SKILL.md` |
| Grade, lista ou carrossel que pode passar de ~120 itens (jogos, capturas, promoções, notícias, conquistas, busca) | `.claude/skills/listas-grandes/SKILL.md` |
| Mudança em tela, input, modal, tema ou navegação | `.claude/skills/nao-regressao/SKILL.md` |
| Antes de dizer "pronto" | `.claude/skills/testing-and-verification/SKILL.md` |
| Fechar, gerar ou publicar uma versão estável | `.claude/skills/revisao-de-versao/SKILL.md` |
| Gerar ou publicar uma Nightling, decidir se algo entra na Nightling ou na estável, ou mexer em atualizador, `fork-release.js` ou no manifesto do site | `.claude/skills/nightling/SKILL.md` |

## Como uma iniciativa anda
1. **Iniciativa nova começa por grilling com o dono**: rodadas de perguntas fechadas, com a
   recomendação primeiro, até as decisões estarem tomadas. As decisões vão para um plano em
   `docs/<INICIATIVA>-PLAN.md`, no molde de `docs/TEMA-CONSOLE-PLAN.md` (decisões numeradas, fatias,
   ambiente de teste). Sem plano, não se escreve código de produto.
2. **Uma branch por iniciativa.** Nunca trabalhe na branch de outra frente nem troque a branch de
   um checkout que outra frente está usando.
3. **Fatias pequenas, testadas em par.** O dono testa e revisa a cada duas fatias, no ambiente de
   teste da iniciativa (dados separados do `data\` real).
4. **Commit só com aval explícito do dono**, um por fatia, só com os arquivos da fatia. Push, merge,
   release e `--force` também só com pedido explícito.
5. **Relatório de fatia**: arquivos mudados e por quê; tabela antes e depois da
   `orcamento-performance`; resultado da `nao-regressao` nos dois temas; testes com a saída real; o
   que não foi testado; decisões provisórias que o dono precisa confirmar.
6. Ao parar no meio, deixe o próximo passo escrito no plano da iniciativa, para outra IA continuar
   sem reexplorar o repositório.

## Modelo por tipo de trabalho
Pedido do dono em 06/12/2026, para poupar token: **todo teste roda em Sonnet, nunca em Opus.**
- Rodar a suíte (`node --test`), a régua (`scripts/perf/medir.mjs`), o `scripts/checar.mjs`, a conferência no
  app pelo CDP com prints, o papel `eng-teste` e qualquer verificação de entrega vão para um subagente
  ou sessão com `model: "sonnet"`.
- Implementação continua em Opus, mas quem implementa não roda a conferência longa no app: ele roda os
  testes do que mexeu e entrega. A conferência completa sai em Sonnet.
- Conferência no app é a suíte Playwright (`scripts/regressao/rodar.mjs`), que roda sem token: rodar e ler só o
  resumo é comando direto ou agente Sonnet; Opus só escreve caso e conserta falha; ninguém dirige o app clique a
  clique pelo CDP, a não ser para depurar uma falha (`testing-and-verification`, 06/12/2026).

## Duas linhas de versão: estável e Nightling
Pedido do dono em 12/12/2026. A `main` é a **estável** (`vX.Y.Z`): só sai com o Portão da versão completo, abaixo.
A branch `nightling` recebe as melhorias do dia a dia e gera versões `vX.Y.Z-nightling.N`, pré-lançamentos que só
chegam a quem liga "Participar das versões Nightling" em Configurações, Atualizações (por aparelho, **desligada por
padrão**). A Nightling passa só pelo portão rápido (`node --test tests/fork`, `checar` rápido e a regressão Playwright
padrão, `rodar.mjs --nightling`, sem os roteiros de Apps); o teste gigante é da estável. Gerar com `node scripts/fork-release.js nightling` (só na branch `nightling`,
nunca move a `main`). Geração e deploy do site só com aval do dono. Detalhes: `docs/NIGHTLING.md`, plano em
`docs/NIGHTLING-PLAN.md` e skill `.claude/skills/nightling/SKILL.md`. Quem abrir este repositório em outro PC segue o
mesmo fluxo.

## Portão da versão
Vale só para a **estável**. Pedido do dono em 06/12/2026, depois de uma versão que chegou ao PC dele com três bugs: **nenhuma versão
sai sem passar o "Portão da versão" da `revisao-de-versao`**. Em resumo: `checar` sem falha sem dono,
revisão de código dos commits de risco (main, atualização, boot de console, sessão de jogo), roteiro de
fluxo real feito no app e conferência em Sonnet por quem não implementou. Bug que escapou vira teste
antes do conserto.

## Agentes revisores
Depois de terminar uma mudança, rode (ou siga manualmente o checklist de):
- `.claude/agents/fork-code-reviewer.md` — qualidade, performance, convenções do fork.
- `.claude/agents/fork-security-reviewer.md` — IPC, caminhos, CSP, operações destrutivas.

## ⚠️ ZONA SENSÍVEL: botões do ROG Ally
Pedido do dono em 22/12/2026, depois de várias versões seguidas em que o M1 e o M2 pararam, todas com os testes verdes.
**M1, M2, volume e a troca de modo pelo Guia funcionam em toda versão, desde o boot console, sem o Armoury Crate.**
Versão com um deles mudo é versão quebrada.
- **Arquivos:** `main/fork/ally-guide.js`, `ally-controller.js`, `system-guide.js`, `console-boot.js`, `main/homemenu.js`, o
  `startup()` do `main/fork/index.js`, `guide-button-modal.js` e a parte "ally" do `renderer/home.js`. Mexeu em um, mesmo
  por outro motivo: leia a skill `ally-botoes` antes e rode `node scripts/portao-ally.mjs` depois.
- **Teste com a configuração real do dono** (`Ctrl+Shift+G`), nunca só com a ideal. Conserto que depende de a pessoa ir
  numa tela e escolher uma opção não é conserto.
- **Nenhum teste daqui é apagado, pulado ou afrouxado** sem o dono pedir. O portão barra a versão.
- **Só o dedo prova o botão.** Sem apertar M1 e M2 no Ally, no boot console, o relatório diz "falta apertar no Ally" e não
  "consertado", e o changelog não promete que "não para mais".

## Regras que nunca podem ser quebradas
1. **Nada de I/O síncrono** (`readFileSync`, `readdirSync`, `statSync`, `copyFileSync`, `execSync`,
   `spawnSync`…) em handler IPC, em código chamado por jogo iniciando/terminando, ou em qualquer loop
   sobre pastas do usuário. Exceção: leitura de um config pequeno na inicialização.
2. **Todo caminho que vem do renderer é hostil**: valide com `isInside()` contra uma raiz conhecida.
3. **Nunca** `shell.openPath` / `shell.openExternal` com valor vindo da tela sem allowlist.
4. **Nenhum caminho pessoal fixo** (`C:\Users\<nome>`, `F:\Projetos`, `J:\...`). Use `os.homedir()`,
   `app.getPath()`, `process.env.APPDATA` ou configuração do usuário.
5. **Nunca** `catch {}` vazio em código novo: no mínimo `log('[fork:modulo] ...', e.message)`.
6. Operação destrutiva sem backup bem-sucedido **aborta**, não continua.
7. Não reescreva textos nem lógica do upstream; crie o seu no `fork/`. Exceção decidida pelo dono em
   06/12/2026: texto visível do upstream pode ser envolvido no `t()` do idioma (só isso, sem mudar a frase
   nem a lógica), com a chave no dicionário `en`.
8. Rode os testes e relate o resultado real (passou/falhou, com a saída).
9. **Input do controle pertence só à camada do topo.** Toda modal/overlay é um `.fk-modal-backdrop` no `<body>` (use `FORK_MODAL.open`),
   fecha por `_fkClose`, arma na soltura dos botões e fecha todas as camadas antes de chamar o
   upstream. Detalhes em `modal-input-isolation`.
10. **Travas de Prova Real para qualquer mudança de UI/CSS/tema/modal (08/12/2026):**
    - **Trava 1 — Teste de efeito real no DOM:** teste unitário de string não basta para CSS/tema/layout. Toda mudança visual precisa de checagem real no DOM renderizado (`getComputedStyle`, bounding box, contraste ou `scrollHeight <= clientHeight`) via Playwright (`scripts/regressao/`).
    - **Trava 2 — Print real obrigatório antes da PR:** antes de declarar pronto ou abrir PR de UI, gerar print real da tela renderizada no ambiente de teste e mostrar ao dono. Se o ambiente impedir o print, **não abrir a PR** — avisar explicitamente que falta validação visual.
    - **Trava 3 — Bloco "Prova real" na PR:** toda PR de UI deve trazer (1) fluxo exato testado, (2) saída real do teste de efeito e (3) print real do resultado.
