# Ajustes de UI (Desktop, Perfil Console, Avatares e Onboarding) · decisões e fatias

Iniciativa: corrigir o posicionamento de Notificações no modo Desktop, melhorar a edição de nome (com teclado virtual) e a galeria de avatares no Perfil do modo Console, adicionar 6 novos avatares (Donkey Kong + elenco principal de *Clair Obscur: Expedition 33*) e centralizar o conteúdo do Onboarding.
Branch: `feat/ajustes-ui-perfil` (em `.claude/worktrees/ajustes-ui-perfil`), criada a partir da `main` (`v1.18.0`, `f5b1421`).
Decisões fechadas com o dono em 02/12/2026, por grilling.

## Decisões

| # | Decisão | Origem |
| --- | --- | --- |
| D1 | **Notificações no modo Desktop (canto superior direito):** remover o botão de Notificações desalinhado da barra lateral esquerda (`recomp-hub.js`) e posicionar um sino compacto fixado no canto superior direito da área principal (com selo de não lidas), mantendo o popover abrindo para baixo/esquerda sem cortar na borda da janela. | Dono (02/12) |
| D2 | **Perfil no modo Console — 2 fluxos dedicados:** separar **"Editar nome"** (camada dedicada com prévia do nome, teclado virtual no padrão do Console com suporte a controle + teclado físico, e botões Apagar/Espaço/Salvar) de **"Trocar avatar"** (galeria ampla em destaque com prévia grande do avatar focado/selecionado à esquerda ou topo, rolagem fluida mostrando todos os 68 avatares sem cortes e foco claro `.fx-focus` / anel branco). | Dono (02/12) |
| D3 | **6 novos avatares (63 a 68):** adicionar `avatar-63.png` a `avatar-68.png` em `renderer/fork/avatars/` no mesmo estilo ilustrado close-up dos avatares existentes: **Donkey Kong** (`63`), **Gustave** (`64`), **Maelle** (`65`), **Lune** (`66`), **Sciel** (`67`) e **Verso** (`68`) de *Clair Obscur: Expedition 33*. Atualizar `AVATAR_COUNT` (`console-profile.js`) e `AVATARS` (`onboarding-ui.js`) para `68`. | Dono (02/12) |
| D4 | **Onboarding centralizado:** centralizar horizontalmente o bloco de conteúdo (`.fko-inner`) e os controles do rodapé (`.fko-foot`) na área principal à direita da barra de etapas (`onboarding-ui.js`), dando respiro confortável em relação ao menu lateral. | Dono (02/12) |

## Ordem das fatias

| Fatia | Escopo | Par de teste |
| --- | --- | --- |
| 1 | 6 novos avatares (`avatar-63.png`..`avatar-68.png`), Notificações no canto superior direito do modo Desktop (`recomp-hub.js`, `notifications-popover.js`, `fork.css`) e Onboarding centralizado (`onboarding-ui.js`) — D1, D3, D4 | A |
| 2 | Perfil do modo Console com 2 camadas dedicadas: **Editar nome** (teclado virtual + teclado físico) e **Trocar avatar** (galeria ampla sem cortes + prévia grande em destaque) (`console-profile.js`, `console-b.css` + testes unitários) — D2 | A |

## Ambiente de teste

Atalho isolado `dev-ui-perfil.bat` na raiz do worktree (dados em `dev-data-ui-perfil\`, sem tocar o `data\` real), permitindo testar:
1. Modo Desktop: sino de Notificações no canto superior direito e abertura do popover;
2. Modo Console → Perfil: botão **Editar nome** (teclado na tela pelo controle + digitação física) e botão **Trocar avatar** (prévia grande, rolagem até o último avatar incluindo Donkey Kong e Expedition 33);
3. Onboarding: textos e etapas centralizados no meio da área principal.

## Estado

02/12/2026: **Implementação concluída** em `.claude/worktrees/ajustes-ui-perfil` (branch `feat/ajustes-ui-perfil`, ainda **sem commit** aguardando teste e aval do dono).

- **Avatares (D3):** `avatar-63.png` (Donkey Kong) e `avatar-64.png` (Gustave · Expedition 33) gerados e incluídos (`AVATAR_COUNT = 64`). Os 4 restantes de *Expedition 33* (**Maelle, Lune, Sciel e Verso**) bateram no limite de cota do gerador de imagens (`HTTP 429 RESOURCE_EXHAUSTED`, reset em ~5 h) e ficaram pendentes para a próxima rodada.
- **Testes rodados:**
  - `tests/fork/ui-perfil.test.js` + `tests/fork/theme-console.test.js`: **28/28 passaram** (0 falhas).
  - `medir.mjs --so estatico`: `abertura_kb = 4038.9 KB` (teto `4158.9`, ok), `console-profile.js = 44.2 KB` (teto `60`, ok), `onboarding-ui.js = 47.1 KB` (teto `60`, ok), `console.css` inalterado vs `main`.
  - **Não rodado:** `checar.mjs --tela --tema todos` (execução fora do sandbox recusada pelo dono).
- **Próximo passo:** dono testar no ambiente isolado (`dev-ui-perfil.bat`) e aprovar o commit; depois do reset da cota de imagens (~5 h), gerar os 4 avatares restantes de *Expedition 33* (`avatar-65.png` a `avatar-68.png`).
