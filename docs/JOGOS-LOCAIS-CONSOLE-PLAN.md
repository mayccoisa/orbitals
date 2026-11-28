# Jogos Locais no modo Console · decisões e fatias

Iniciativa: a busca de jogos locais (migrada da extensão do Playnite "Busca de Jogos Locais") passa a ser usada de
verdade, a partir das pastas mapeadas, no modo Console (TV). Branch: `feat/jogos-locais-console`, a partir da
`main`. Entra na release pela `release/1.10`. Decisões fechadas com o dono em 28/11/2026.

## O que já existe (validado em 28/11/2026, app real, dados isolados)

- Back end completo em `main/fork/local-library.js`: pastas monitoradas, varredura assíncrona (profundidade 5),
  lista de executáveis ignorados, importação, histórico, integridade e "procurar de novo" para jogo que mudou de
  pasta. Na primeira abertura, importa as pastas da extensão do Playnite (`ExtensionsData\186d9374-…\config.json`).
- Teste de ponta a ponta: pasta com 3 jogos e 3 executáveis de "lixo" (`UnityCrashHandler64.exe`, `unins000.exe`,
  `vc_redist.x64.exe`). A varredura achou os 3 jogos em 10 ms, inclusive `Hades II/Ship/Hades2.exe`, e ignorou os 3.
  Importou os 3, uma nova varredura não duplicou e os jogos aparecem na prateleira `local`.
- Tela `renderer/fork/local/local-ui.js`: abre só pelas Configurações do tema Padrão e pelos layouts Hub. No Console
  não há entrada. O anel de foco do Console anda dentro dela e Esc/B fecha.

Problemas encontrados:
1. Sem entrada no modo Console.
2. Visual genérico (azul, fora dos tokens do Console) e texto com jargão ("relink", "blacklist").
3. A modal monta o `.fk-modal-backdrop` na mão em vez de `FORK_MODAL.open` (regra 9 do `AGENTS.md`), e o foco DOM
   fica na camada de baixo (o anel visual está certo; confirmar que A não aciona nada embaixo).
4. Os `await` dos botões não tratam erro: uma IPC que falha deixa a tela presa em "ocupado".
5. Dá para mapear uma pasta perigosa (`C:\` inteiro) e a varredura percorreria o disco todo.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Entrada:** na seção Biblioteca, a plataforma "Jogos Locais" ganha "Buscar novos jogos" e "Pastas"; atalho também em Configurações. | Dono, 28/11 |
| D2 | **Refazer a tela no padrão Console:** mesmas funções, tokens do Console, texto simples em pt-BR, A/B/LB/RB, `FORK_MODAL`. | Dono, 28/11 |
| D3 | **Varredura ao abrir, só avisando:** 1 min depois de abrir, varre em segundo plano; jogo novo vira notificação "X jogos novos encontrados" que abre a tela para importar. Nada é importado sozinho. | Dono, 28/11 |
| D4 | **Recusar pasta perigosa:** raiz de disco, Windows, Arquivos de Programas inteiro e a pasta do usuário inteira, com o motivo (`dangerousRootReason` de `util/safe-path.js`). | Dono, 28/11 |

## Fatias

1. D4 + erro tratado: recusa no `addFolder`, `try/catch` nos botões, teste em `tests/fork/`.
2. D2: a tela refeita em `renderer/fork/local/` com `FORK_MODAL.open` (skills `modal-input-isolation`, `padrao-visual`).
3. D1: entrada na Biblioteca do Console e em Configurações (skill `modos-de-interface`).
4. D3: varredura de abertura com `notificacoes` (custo zero no boot: só depois de 1 min, `unref`).

Cada fatia: `nao-regressao` nos dois temas, `orcamento-performance` (estático e boot), revisores.

## Ambiente de teste

`ORBITALS_DATA_DIR` com `local-library.json` apontando para uma pasta temporária de jogos falsos (roteiro usado em
28/11: pastas com `.exe` de verdade e de lixo). Nunca as pastas reais do dono nos testes.

## Próximo passo

Fatia 1, na branch `feat/jogos-locais-console` a partir da `main`.
