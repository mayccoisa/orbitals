# Gerenciador de Mods · decisões e fatias

Iniciativa: adicionar, remover, habilitar, desabilitar e ordenar prioridade de mods por jogo, com staging isolado, hardlink NTFS / cópia assíncrona e backup obrigatório.
Decisões fechadas com o dono em 01/12/2026, por grilling e benchmark (Vortex/Gale + Fluffy + adaptadores).

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **V1** cobre jogos de **PC** (Steam, Epic, GOG, Jogos Locais e Recomps); **V2** adiciona adaptadores para Emuladores (Switch/Ryujinx, Dolphin, PCSX2, RPCS3). | Dono, 01/12 |
| D2 | Staging isolado + **Hardlink NTFS** no mesmo drive, com fallback para **cópia assíncrona** entre drives. Arquivo original do jogo que seria sobrescrito recebe **backup obrigatório antes** (falhou backup → aborta). | Dono, 01/12 |
| D3 | Pasta de staging configurável nas Configurações (padrão `<userData>/mods-staging/`), permitindo apontar para o HD principal de jogos. | Dono, 01/12 |
| D4 | Fluxo Desktop/Console: adicionar por `.zip`/`.7z`/`.rar` ou pasta local (com remoção automática de pasta-envelope); na TV habilitar/desabilitar, reordenar prioridade e remover com confirmação. | Dono, 01/12 |
| D5 | Conflitos resolvidos por ordem de prioridade simples (mod de maior ordem vence) com selo visual de conflito. | Dono, 01/12 |
| D6 | Somente a conta principal (`p1`) pode alterar mods (outras contas apenas visualizam/jogam); bloqueado enquanto o jogo estiver rodando; caminhos validados com `isInside()` / `dangerousRootReason()`. | Dono, 01/12 |

## Fatias

| Fatia | Escopo | Status |
| --- | --- | --- |
| 1 (V1 PC) | Motor `main/fork/mods.js` (staging, hardlink/cópia, backup/restore obrigatório, conflitos, travas `p1` e `isGameRunning`) + resolução de pasta de jogo + IPC + testes | Em execução |
| 2 (V1 PC) | Aba `Mods` no perfil do jogo (tema Console `console-mods.js/.css` + tema Padrão `game-details-ui.js`) + pasta de staging em Configurações | Em execução |
| 3 (V2 Emuladores) | Adaptadores nativos para Switch/Ryujinx, Dolphin, PCSX2 e RPCS3 | Planejada para depois da V1 |

## Ambiente e verificação

- Branch/worktree isolado: `feat/mods-jogos` em `.claude/worktrees/mods-jogos` (base `release/1.16`).
- Testes automatizados em `tests/fork/mods.test.js`, `tests/fork/wiring.test.js` e `tests/fork/theme-console.test.js`.
