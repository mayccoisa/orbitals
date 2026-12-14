# Abertura em constelação e novidades remodeladas · decisões e plano

Iniciativa: refazer a abertura do logo como uma constelação que se liga e vira o símbolo, e remodelar o
card de novidades (pós-atualização e lista em Configurações) com a mesma linguagem, mais reto, com texto
menor e mais suave.

Decisões fechadas com o dono em 12/12/2026.
Branch da iniciativa: `feat/constelacao-abertura`, em worktree própria (`.claude/worktrees/constelacao`),
cortada da `main` na v1.34.0. O checkout principal fica em `feat/abertura-por-plataforma` e não deve ser trocado.

---

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Alcance da animação:** só a abertura do logo (~3 s, `renderer/fork/brand/intro.js` e `brand.css`). O boot do Console e a abertura por plataforma ficam fora. | Dono |
| D2 | **Conceito:** estrelas surgem no escuro, linhas finas as ligam e, no fim, a constelação vira o símbolo parado (4 botões e anel). O que aparece no fim é exatamente o logo de hoje, sem troca de imagem. | Dono |
| D3 | **Mantém o contrato da LOGO-INTRO-PLAN:** ~3 s, pulável por qualquer botão ou tecla, só `transform` e `opacity` em camadas de `<div>` (D6 do plano do logo), contrato `window.__splash` / `ORBITALS_INTRO.start()` intacto, fallbacks de `perf-low`, `perf-handheld` e `reduce-motion` mostram o logo parado. | Contrato atual |
| D4 | **Novidades, alcance:** o card que abre na primeira execução de cada versão e a lista em Configurações, Sistema, Novidades, no Desktop e no Console. | Dono |
| D5 | **Novidades, linguagem:** constelação. Cada novidade é um ponto ligado por linha fina aos outros. Cantos retos ou de raio pequeno, texto menor e mais leve, cores suaves. Estado por fundo e cor de texto, hierarquia por peso e tamanho, peso máximo 600, sem barra colorida ao lado de título e sem sombra colorida. | Dono + guia.md |
| D6 | **Protótipo antes do app (fatia 0).** Página HTML local em `dev-data/prototipo-constelacao/index.html` (ignorada pelo git) com a abertura (controle de velocidade e "main thread ocupado") e o card nos dois temas. Nenhum código de produto sem o dono aprovar. | Dono |
| D7 | **Implementação** roda no DeepSeek (`deepseek-v4-pro`) em CLI, na worktree; diff revisado e testes rodados por quem pediu. Commit só com aval. | Dono |

---

## Fatias

| Fatia | Escopo | Arquivos | Par |
| --- | --- | --- | --- |
| 0 | **Protótipo HTML:** abertura em constelação (pontos, linhas, virada em símbolo) e card de novidades novo, nos temas escuro e claro. | `dev-data/prototipo-constelacao/` (fora do git) | A |
| 1 | **Abertura no app:** reescrever a coreografia de `intro.js` e `brand.css` conforme o protótipo aprovado, mantendo D3. | `renderer/fork/brand/intro.js`, `brand.css` | A |
| 2 | **Card pós-atualização e lista:** CSS e marcação do card e da lista, Desktop e Console, `t()` nos textos novos. | `renderer/fork/updater/`, `renderer/fork/fork.css`, `renderer/whatsnew.js` (só ganchos) | B |
| 3 | **Provas:** `orcamento-performance` antes e depois, `nao-regressao` nos dois temas, Playwright de efeito real no DOM, prints reais (trava 2 do AGENTS.md). | `scripts/regressao/`, `tests/` | B |

---

## Próximo passo

Fatia 0: construir o protótipo e mostrar ao dono.
