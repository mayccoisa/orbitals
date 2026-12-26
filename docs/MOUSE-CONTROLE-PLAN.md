# Controle como mouse nos Apps

Pedido do dono em 25/12/2026: "dentro dos apps o controle não serve para ser usado porque não consigo navegar", com
pedido de olhar como o Aniki e o LaunchMe fazem.

## Por que o controle não funcionava
Dois problemas, um deles defeito:

1. **Defeito.** O Orbitals só lê o controle com o foco do Windows na tela dele. Todo site, ao carregar, toma esse foco, e
   ele só voltava quando a página terminava de carregar tudo. Medido em 25/12/2026: 1 a 6 s sem controle por abertura.
   Se uma imagem ou anúncio nunca terminasse, o controle ficava morto até fechar o app por fora, sem B nem View. No
   YouTube havia uma devolução, mas pedida dentro do próprio evento de foco, onde o Windows a ignora.
2. **Falta.** O ponteiro existia só no analógico direito, só aparecia depois de mexido e nada na tela o anunciava. Nos
   programas instalados vinha desligado, com velocidade fixa (2,8 s para cruzar uma tela 4K).

## Como os outros fazem
| | LaunchMe | Aniki (Gamepad Mouse) | Orbitals agora |
| --- | --- | --- | --- |
| Ligar | L3 + R3 | View + R3 por 0,6 s | já abre ligado; toque curto em L3 + R3 |
| Ponteiro | esquerdo | direito | esquerdo |
| Rolar | direito | esquerdo | direito |
| Clicar | R2 | A | A |
| Direcional | continua navegando | teclas | anda de item em item |
| Velocidade | cruza a tela em ~0,9 s, curva fina no centro | ajustável | igual ao LaunchMe |
| Sinal na tela | marca de controle no ponteiro | aviso ao ligar e desligar | os dois |

## Decisões do dono (25/12/2026)
| # | Decisão |
| --- | --- |
| M1 | Abre ligado, e L3 + R3 liga e desliga |
| M2 | Analógico esquerdo move, direito rola, A clica, direcional de item em item |
| M3 | Vale para YouTube, YouTube Music, Stremio e programas instalados abertos pelos Apps |
| M4 | Em programa instalado o ponteiro do Windows é movido pelo controle; L3 + R3 desliga |

## Provisórias (confirmar com o dono)
- L3 + R3 **segurado** continua fechando o programa ou jogo; só o toque curto liga e desliga o mouse.
- Mexer no direcional esconde o ponteiro, e mexer no analógico o traz de volta. O A só clica no ponto depois que a pessoa
  moveu o ponteiro; antes disso, é o A de sempre, no item destacado.
- Com um vídeo grande tocando, o ponteiro some depois de 3 s parado.
- O cursor do Guia (Cursor do Gamepad) usa a mesma conta e ganha a velocidade pela tela. O resto dele não mudou.
- Quem tinha desligado "Controller as mouse" de um programa nas Configurações continua com ele desligado.

## Fatias
1. **Foco.** Devolver o foco logo depois de o site tomá-lo e liberar o controle quando a página já dá para usar.
2. **Mouse nos sites.** Ponteiro, rolagem, marca, aviso e L3 + R3.
3. **Mouse nos programas.** Ligado de fábrica, velocidade pela tela, toque curto em L3 + R3.

Fora: jogos, sites de TV por assinatura no motor do Edge além do que as fatias 2 já dão,
M1/M2 do Ally, ponteiro nas telas do próprio Orbitals.

## Pedidos do dono

| Pedido (25/12/2026) | Prova |
| --- | --- |
| O controle não servia dentro dos Apps | Foco: `web-apps.test.js` ("nunca termina de carregar" e "toma o foco") e medição com foco real do Windows |
| Controle vira mouse, já ligado, L3 + R3 | `web-apps.test.js`, `apps-console.test.js`, caso `fluxo-apps-navegador` e prints no YouTube, YouTube Music e Stremio de verdade |
| Também nos programas instalados | `mouse-controle.test.js`: roda o trecho do leitor de controle no PowerShell |
| Login do YouTube Music recusado como "não confiável" | `web-edge.test.js` e o login no app de verdade: o ponteiro clica em Fazer login, o Google aceita o e-mail e pede a senha |

Falta conferir no PC dele, com o controle na mão: a velocidade, e um programa instalado de verdade (Stremio).

## Como medir foco sem abrir janela na tela
O Playwright finge que a página tem foco, então a suíte não vê este tipo de defeito. Um processo aberto noutra área de
trabalho do Windows (`CreateDesktop`, `STARTUPINFO.lpDesktop`) ganha foco de verdade sem aparecer nem atrapalhar quem usa o PC.
