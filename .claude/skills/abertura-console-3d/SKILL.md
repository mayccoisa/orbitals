---
name: abertura-console-3d
description: Modelar e animar a abertura de jogos por plataforma no Orbitals. Use para criar ou refinar o console 3D, a embalagem, a mídia, o mecanismo de inserção e a passagem ao emulador com foco na fidelidade visual. A navegação do modo Console e as capas da biblioteca têm fluxos próprios.
---

# Abertura por plataforma

Comece por `docs/ABERTURA-PLATAFORMA-PLAN.md`. Use a [captura do PS2](../../../docs/evidencias/abertura-ps2/transferencia.png) como referência de enquadramento, detalhe e leitura em TV. O aparelho, o gesto e o fundo mudam com a plataforma.

## Refinar um aparelho existente

Para polir um modelo, siga o [roteiro de fidelidade visual](references/refinamento-visual.md) antes de alterar a malha. Aplique a mesma sequência a cada revisão, inclusive quando o pedido for repetir o acabamento de outro console.

## Reconhecer o aparelho

1. Identifique a revisão e a orientação escolhidas. Confira uma vista frontal, uma em perspectiva e o mecanismo aberto em fotos, manual ou vídeo. Registre o que veio da referência e o que foi estimado. PS2 Fat e Slim, por exemplo, têm mecanismos diferentes.
2. Marque largura, altura, profundidade, tamanho da mídia e pontos de contato. Use uma escala única. No modelo atual, 1 unidade equivale a 10 cm. Defina os eixos locais do console antes de posicionar a câmera.
3. Faça três poses estáticas antes de animar. Confira a silhueta fechada sem depender da marca, a abertura livre e a mídia assentada. Se o disco atravessa a quina, corrija o curso, o plano ou a orientação da peça. Esconder a mídia com opacidade mascara a colisão.

## Construir o modelo

- Em `renderer/fork/theme/console-boot-3d.js`, use o Three.js já exposto em `BS3D`. Separe corpo, base, leitor, mídia, embalagem e tampa em grupos locais. Instale cada pivô na dobradiça, trilho ou eixo físico.
- Comece pelos volumes que recortam a silhueta. Trabalhe depois os vãos das portas, grelhas, botões, LEDs, guias e serigrafia. Reserve geometria para espessura e paralaxe. Use textura para inscrições e granulação. Confira no tamanho final se cada detalhe é legível.
- Diferencie plástico fosco, superfície polida e metal por rugosidade, reflexo e luz lateral. Apoie a base e a caixa no mesmo piso. A luz de recorte deve separar o preto do fundo sem apagar as junções.
- Reutilize as marcas locais de `renderer/fork/logos/` e a capa recebida do jogo. Preserve a arte inteira na caixa, inclusive faixas já impressas. Faça o recorte do rótulo em outra textura, centralizada, com furo e borda. Mostre o encarte e a fixação interna quando a caixa abrir. Teste sem arte e com carga tardia.
- Escolha sinais visuais da época para o cenário. Desenhe elementos estáticos uma vez. Deixe o percurso da mídia e o rodapé livres em 720p, 768p e 1080p.

## Animar o mecanismo

Escolha a ação pela peça real. A classificação de mídia em `renderer/app.js` ajuda a localizar a plataforma. Confirme a revisão antes de cadastrá-la em `PLATFORMS` de `console-boot-anim.js`.

| Mecanismo | Ação que precisa ser visível |
| --- | --- |
| Bandeja | Estender no trilho, alinhar o disco ao rebaixo, assentar, recolher o conjunto. |
| Tampa superior | Abrir pelo eixo da tampa, liberar o raio de passagem, descer o disco sobre o eixo central e fechar. |
| Fenda motorizada | Alinhar à boca do leitor antes do contato. A partir da captura pelos roletes, manter a translação no eixo. |
| Cartucho ou UMD | Conferir orientação, conector e guias. Seguir o curso do encaixe ou da portinhola da revisão escolhida. |

Converta a origem na caixa e o alvo no leitor para o mesmo referencial com `localToWorld` e `worldToLocal`. Na saída, afaste primeiro o furo do pino. Durante a transferência, use uma curva contínua com tangentes de saída e chegada compatíveis com o encaixe. No PS2, `CubicBezierCurve3.getPointAt` distribui o percurso por comprimento. Aplique aceleração e desaceleração ao percurso inteiro para evitar paradas entre trechos. Use tempo decorrido, sem incremento fixo por quadro.

Mantenha a mídia imóvel quando presa. Limite a inclinação ao trecho livre e zere a rotação ao assentar. Depois do contato, derive a posição da mesma transformação da gaveta. Confira se a borda desaparece por oclusão. Sincronize som e vibração com abertura, contato e fechamento, respeitando as preferências do app.

## Integrar e verificar

- Preserve o carregamento sob demanda em `renderer/fork/layouts/manager.js`. Se o modelo ainda não estiver pronto ou a opção estiver desligada, devolva o fluxo ao app. Garanta alternativa em CSS sem WebGL e uma pose estática em movimento reduzido.
- No tema Console, mantenha o painel de `console-launch.js` como origem de status, etapas e comandos. No Padrão, confira `runInsert` e o rodapé próprio. A animação pode terminar antes do jogo. Só anuncie execução após confirmação do app. Se o jogo ficar pronto cedo, interrompa a cena sem retardar a janela.
- Pare de pedir quadros ao terminar o movimento. Redesenhe quando chegarem texturas ou mudar o tamanho. Ao sair, cancele temporizadores e quadros, descarte texturas, geometrias, materiais, sombras e ambiente. Teste a segunda abertura na mesma sessão.
- Para o PS2, execute `node scripts/regressao/abertura-ps2.mjs console` e repita com `padrao`. Com `--video`, o roteiro salva quadros a cada 40 ms na pasta temporária indicada. Para uma prévia privada, acrescente `--capa` seguida pelo caminho do JPEG e pelo título. Para os modelos de `console-boot-portable.js`, use `--plataforma=psp`, `--plataforma=sw`, `--plataforma=psx` ou `--plataforma=gba`. No PSP e no Switch, acrescente `--detalhe` para conferir o perfil das teclas. Confira se a caixa aberta deixa o controle livre, se o rótulo está do lado correto e se o leitor continua visível na aproximação.
- Revise caixa fechada, saída, meio do percurso, contato e recolhimento. Meça a barra no DOM, teste retorno antecipado, falta de capa e outra plataforma. Verifique também o custo pela skill `orcamento-performance`.
- Distinga a prévia por relógio controlado da execução real. Para demonstrar a passagem ao jogo, capture o lançamento pelo Orbitals até o primeiro quadro reconhecível no emulador. Confira a gravação e registre a origem do sinal de pronto. Use a capa fictícia na evidência compartilhada. Deixe ROMs, BIOS, dados pessoais e artes da biblioteca fora do Git.
