# Fila · Polimento Desktop & Nuvem RECOMP

Fila registrada a pedido do dono em 16/12/2026 para execução nas próximas rodadas (após aprovação/fechamento da Biblioteca Desktop).

## Itens na fila

1. **Configurações Desktop — ícones na navegação lateral e espaçamento**
   - **Referência:** tela de Configurações do RecompLauncher (menu lateral de seções com ícones alinhados e espaçamento limpo entre a coluna de categorias e o conteúdo à direita).
   - **Escopo:** adicionar ícones SVG canônicos em todas as categorias da navegação lateral das Configurações Desktop (`renderer/fork/desktop/desktop-settings*.js` / `.css`) e refinar espaçamentos e proporções entre menu lateral e cards de conteúdo.

2. **Notícias Desktop — lista à esquerda, leitura à direita (igual ao Console)**
   - **Escopo:** inverter o layout atual de Notícias no Desktop (`recomp-hub.js` / `desktop-shell.css` / `desktop-pages.css`):
     - Coluna esquerda: listagem rolável de matérias.
     - Coluna direita: painel de leitura da matéria selecionada.
     - Clicar em qualquer matéria da lista carrega o artigo no painel direito.
     - O botão de abrir a matéria completa/no navegador fica **dentro do artigo** no painel direito (mesmo padrão do Modo Console).

3. **Sidebar Desktop — borda no componente de perfil**
   - **Escopo:** adicionar borda/contorno sutil (`border` + raio consistente com `--rcd-*`) em volta do bloco de avatar, nome e nível do usuário no topo da sidebar Desktop (`recomp-hub.js` / `desktop-shell.css`), deixando explícito que se trata de um componente clicável de perfil.

4. **Hub Cloud — travar envio automático de atividade de jogos RECOMP**
   - **Motivo:** atualizar um jogo RECOMP dispara contagem de atividade mesmo sem sessão real de jogo.
   - **Escopo:** bloquear o envio automático de atividades/sessões originadas de `recomp` para a nuvem (`main/fork/cloud*` / `activity*`), mantendo os envios de RECOMP estritamente manuais para preservar dados reais de jogo.

5. **Página do jogo Desktop — ícones nas guias**
   - **Escopo:** adicionar ícones SVG canônicos nas abas da página do jogo no Modo Desktop (`renderer/fork/desktop/desktop-game.js` / `desktop-game-tabs.js` / `desktop-game.css`): `Visão geral`, `Conquistas`, `Capturas`, `Dados salvos`, `Mods` e `Manual & encartes`.

6. **Sidebar Desktop — menu `Saves` + corrigir vínculo da aba `Dados salvos` com Save Vault**
   - **Escopo:**
     - Adicionar o item `Dados salvos` (Saves) na navegação principal da sidebar Desktop (`recomp-hub.js`), logo abaixo de `Notícias`.
     - Investigar e corrigir o matching da aba `Dados salvos` na página do jogo Desktop (`desktop-game-tabs.js` / `save-vault`) para que jogos que já têm save no Save Vault (como `Yu-Gi-Oh! GX Tag Force` de PSP) exibam seus backups usando exatamente a mesma regra do Save Vault.

7. **Selo "TEMA OCULTO · AUREUM RIFT" (`lucky-theme`) — posição e confirmação ao sair**
   - **Problema:** o selo fixo no canto inferior esquerdo sobrepõe a marca/versão `Orbitals v1.38.0-nightling.12` no rodapé da sidebar, e clicar nele sai do tema raro imediatamente sem perguntar.
   - **Escopo:** reposicionar o selo para um local limpo sem tampar nada (ex.: canto inferior direito ou integrado discretamente) e exigir confirmação modal antes de desativar o tema oculto.
