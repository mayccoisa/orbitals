# Plano — Capturas e Cofre de saves no Tema Console

## Contexto e objetivo
Substituir as telas legadas/placeholder das abas **Capturas** e **Cofre de saves** no Perfil do Tema Console por módulos dedicados em `renderer/fork/theme/`, seguindo estritamente o `guia.md`, a linguagem da aba **Conquistas** (`console-achievements.js`) e as prévias aprovadas pelo dono. O Tema Padrão (`captures/captures-ui.js` e `memorycard/memory-card-ui.js`) permanece intacto.

## Decisões aprovadas
1. **D1 · Capturas — Topo em linha única sem redundância**: faixa única superior com emblema, total de capturas, contador de jogos (`ICONS.game`) e pendentes; ações à direita (`Capturar`, `Organizar`, `Abrir pasta`, `Atualizar`, `Configurações` em modal). Sem cards redundantes de Prints/Vídeos no topo e sem botão branco competindo com os filtros.
2. **D2 · Capturas — Filtros e Grade 16:9**: pílulas `Tudo`, `Prints`, `Vídeos`, busca inline, chips `Jogo` e `Ordenar`. Grade de 4 colunas em `1920×1080` e 3 em `1366×768`. Vídeos com selo translúcido escuro + play monocromático (zero vermelho/ciano neon).
3. **D3 · Capturas — Lightbox e Configurações nativos**: camadas via `engine.pushLayer`/`popLayer` no `.fkc`, com navegação `←/→` e `LB/RB`, filmstrip, confirmação em 2 passos para exclusão e modal de configurações com sub-abas `Regras e pastas` e `Histórico / Log`.
4. **D4 · Cofre de saves — Estética Memory Card limpa**: cabeçalho em 1 linha com cartucho tátil de Memory Card (LED que pulsa ao gravar), `Memory Card · SLOT 1`, contagem de jogos/blocos/MB + medidor segmentado; filtros (`Todos`, `Consoles`, `Steam`, `Não-Steam e Locais`) + busca.
5. **D5 · Cofre de saves — Grade limpa + detalhes só ao clicar**: bandeja de blocos em largura total (5 colunas em `1920×1080`, 4 em `1366×768`) com pedestal estilo PS2, plataforma, indicador `AUTO`, nome, tamanho/slots e **data do último backup**, além de slots livres pontilhados. Ao clicar/pressionar Enter em um bloco, abre o modal dedicado do jogo com `Gravar bloco agora` (barra *"Gravando bloco no Memory Card… Não desligue o console"*), `Auto-Backup`, `Abrir pasta` e lista de slots gravados com `Restaurar` (backup prévio automático) e `Excluir` (confirmação em 2 passos).
6. **D6 · Reúso total de IPC**: zero canal IPC novo; uso direto das APIs `captures*` e `saveVault*` já existentes no `preload.js`.

## Fatias
- **Fatia 1**: `renderer/fork/theme/console-captures.css` + `renderer/fork/theme/console-captures.js` + registro em `manager.js` e `console.js`.
- **Fatia 2**: `renderer/fork/theme/console-saves.css` + `renderer/fork/theme/console-saves.js` + registro em `manager.js` e `console.js`.
- **Fatia 3**: Testes unitários em `tests/fork/console-captures-saves.test.js` + verificação da suíte completa de testes.
