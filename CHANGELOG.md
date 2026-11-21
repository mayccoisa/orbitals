# Changelog — Meu Hub

Todas as novidades e melhorias das versões oficiais do **Meu Hub** (`mayccoisa/meu-hub`) são documentadas neste arquivo e exibidas automaticamente dentro do aplicativo quando uma nova versão está disponível.

## [1.1.1] - 2026-11-21

### Correções & Melhorias
- **Inicialização Automática com o Windows Corrigida:** o atalho de inicialização (`Startup\Meu Hub.lnk`) agora aponta diretamente para o executável nativo do **Meu Hub** (`electron.exe`) sem depender de `npm` global no `PATH` nem abrir janela de terminal minimizada.
- **Migração Automática de Atalho Legado:** instalações em pasta que possuíam o atalho antigo `Boxshelf.lnk` são migradas automaticamente na abertura para o novo `Meu Hub.lnk`.
- **Scripts de Inicialização Independentes:** os atalhos `.bat` do projeto agora iniciam o `electron.exe` diretamente quando `node_modules` já está presente, com suporte automático ao Node portátil.

## [1.1.0] - 2026-11-21

### Destaques
- **Auto-Atualizador Transparente 100% Próprio (`mayccoisa/meu-hub`):** verificação exclusiva nas nossas releases oficiais, com tela nativa de **"O que há de novo"**, opções **Atualizar agora** ou **Depois**, barra de progresso em tempo real e reinício automático transparente.
- **Indicador Rápido de Versão & Atualizações:** selo clicável de versão (`v1.1.0`) no topo do Hub e na barra lateral para consultar a versão atual e buscar novas atualizações a qualquer momento pelo mouse, teclado ou controle.
- **Novo Visual da Tela de Início (`6 por linha`):** fileiras horizontais de jogos redesenhadas com cards maiores em caixas escuras unificadas ao estilo das Notícias e novo ícone compacto de histórico (`↺`) no lugar do texto *"Última vez:"*.

### Melhorias & Correções
- **Isolamento Total de Comandos:** bloqueio em fase de captura entre o **Meu Hub Guide**, janelas modais e a interface/jogos ao fundo para impedir cliques ou botões duplicados por trás dos menus.
- **Central de Notícias Gamer em PT-BR:** decodificação completa de entidades HTML acentuadas (`ç`, `ã`, `é`, `ê`, `ó`, etc.) nos feeds RSS.
- **Segurança na Atualização:** validação criptográfica `SHA-256` dos pacotes, backup preventivo automático da pasta `data/` antes de aplicar qualquer atualização e preservação integral de bibliotecas, capas, saves e configurações.

## [1.0.0] - 2026-11-21

### Destaques
- Primeira versão oficial do **Meu Hub** com sistema próprio de Releases e Auto-Atualização transparente integrado ao nosso repositório (`mayccoisa/meu-hub`).
- **Meu Hub Guide (estilo Xbox Compact Guide):** overlay rápido pelo botão `Home / Guia` com pausa automática de jogos em tela cheia (`NtSuspendProcess`), Volume Master, troca de Saída de Áudio, Bluetooth, Rede, Modo Avião e atalho de FPS (`Ctrl + O`).
- **3 Layouts Visuais Instantâneos:** Hub no Topo (`platform-hub`), Menu Lateral (`recomp-hub`) e Prateleira 3D (`shelf3d`), com separação de lojas de PC (Steam, Epic, GOG, Ubisoft, EA, Xbox, Battle.net).

### Novidades
- **Biblioteca de Jogos Locais (`Locais`):** scanner inteligente com filtro de executáveis, tags automáticas por disco (`HD D:`, `HD F:`), checagem de integridade e relink de jogos movidos.
- **Capturas & Organizador Automático:** galeria paginada de alta performance com miniaturas de vídeo, lightbox com prévia inferior e organização automática por jogo e sessão.
- **Painel de Atividade, Loja & Save Vault:** mapa de calor de sessões, promoções e Wishlist da Steam, central de notícias gamer em PT-BR e backups versionados de saves em `.zip`.
- **Auto-Atualizador Transparente:** verificação automática de novas versões, tela de novidades no controle/teclado/mouse, download com validação `SHA-256`, backup automático de segurança e reinício transparente.
