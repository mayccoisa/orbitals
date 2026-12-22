# Guia lateral compacto

## Decisões visuais
1. Unir a barra de abas ao painel lateral e suavizar o escurecimento do jogo.
2. Ordem das abas no teclado e no controle. Início, Música, Capturas, Controles, Desempenho, Perfil e Configurações.
3. Manter o volume em Início e Música. Abrir conquistas à direita quando houver espaço. Colocar o buffer e a taxa de quadros da gravação em Configurações.
4. Mostrar quatro posições. O modelo selecionado muda o desenho do teste e a identificação dos botões na janela atual. A fonte dos comandos pode ser nativa, Gamepad API ou teclado. O Windows informa faixas de bateria em dispositivos XInput compatíveis.

## Verificação
Usar scripts/regressao/guia-compacto.cjs em 720p ou com a opção --1080p. O roteiro abre o renderer com a ponte simulada. No Electron, conferir os casos do Guia dos temas Padrão e Console em scripts/regressao/rodar.mjs. Testar a vibração, a bateria, dois controles físicos e uma partida com gravação antes de publicar uma versão.

## Backlog

### Sincronizar controles com os emuladores
Pendente. Ao iniciar um jogo, associar as posições 1 a 4 do Guia aos jogadores correspondentes no emulador. Validar conexão, desconexão e reconexão sem trocar jogadores. Mapear suporte por emulador, preservar perfis personalizados e informar quando a associação automática não estiver disponível. Testar com dois dispositivos iguais e com controles USB e Bluetooth.
