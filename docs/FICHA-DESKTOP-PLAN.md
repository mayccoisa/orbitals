# Ações da ficha de jogo no Desktop

Base nightling 2327f9d. Na foto do portátil, a regra até 1360 px em renderer/fork/desktop/desktop-game.css faz .fkd-act ocupar a largura da grade e empurra as abas para baixo.

## Decisões

D1. Em desktop, agrupar Jogar, Favoritar e Mais opções abaixo dos dados do título, à direita da capa, em todas as larguras. Reutilizar .fkd-act-row e os botões de desktop-game.js com os mesmos ícones e eventos. Preservar Instalar e a explicação da loja.

D2. Mostrar o histórico apenas em Última vez. Remover a repetição no cabeçalho. Console e gráfico permanecem como estão.

## Fatia única

Ajustar marcação e grade local. Conferir na ficha renderizada em ambiente isolado sem dados reais, em 1280 e acima de 1360 px. Verificar alinhamento com o título, ausência de recorte, estado sem instalação e título longo.

## Correções solicitadas na mesma ficha

D3. Dias sem tempo de jogo têm altura zero no gráfico, mesmo quando há atividade no período. Validar período misto.
D4. Exibir o tamanho real de jogos locais no disco quando for possível identificar a instalação. Preservar valores conhecidos e o estado não instalado. Verificar com arquivos temporários.
D5. Manter a capa vertical. Usar o fundo panorâmico do jogo em toda a largura até as abas, acompanhando a altura do conteúdo. Na ausência da arte, usar captura ou capa.
